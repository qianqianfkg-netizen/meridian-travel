"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  CloudOff,
  FolderOpen,
  Globe2,
  HardDrive,
  ImagePlus,
  Loader2,
  Moon,
  RefreshCw,
  RotateCw,
  Satellite,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { PhotoRecord } from "@/types/schema";
import {
  EMPTY_SCAN_STATS,
  type AlbumBucket,
  type GlobeMarker,
  type ScanStats,
} from "@/types/globe";
import {
  albumStats,
  buildAlbumBuckets,
  clearGeocodeMemoryCache,
  createClusterIndex,
  planPendingPlacement,
  setPlaceLanguage,
  type PlaceLanguage,
  type UnplacedCluster,
} from "@/lib/globe/city-clustering";
import {
  demoPhotos,
  DEMO_COUNTRY_COUNT,
  DEMO_DISTRICT_COUNT,
} from "@/lib/globe/demo-photos";
import {
  filesFromDataTransfer,
  generateDisplayPreviews,
  isSupportedFile,
  MAX_PREVIEWS_PER_ALBUM,
  MAX_TOTAL_PREVIEWS,
  pickDirectoryFiles,
  scanPhotoFiles,
  supportsDirectoryPicker,
  yieldToMainThread,
} from "@/lib/globe/photo-scanner";
import {
  countGlobeStoredKeys,
  deleteGlobeFootprint,
  getGlobePhotoBlobs,
  loadGlobeFootprint,
  putGlobePhoto,
  saveGlobeIndex,
} from "@/lib/globe/globe-storage";
import {
  clearPendingPhotos,
  loadPendingPhotos,
  savePendingPhotos,
  removePendingPhotos,
  type PendingRecord,
} from "@/lib/globe/pending-storage";
import {
  forwardGeocode,
  GeocodeUnavailableError,
} from "@/lib/globe/place-search";
import {
  loadClockOffset,
  loadPlaceLanguage,
  saveClockOffset,
  savePlaceLanguage,
} from "@/lib/globe/prefs";
import { extractPhotoMeta } from "@/lib/globe/exif";
import { clearPlaceCache } from "@/lib/globe/place-cache";
import { UnplacedClustersPanel } from "@/components/globe/unplaced-clusters-panel";
import { formatDateShort } from "@/lib/globe/format";
import {
  AlbumDrawer,
} from "@/components/globe/album-drawer";
import { PhotoLightbox } from "@/components/globe/photo-lightbox";
import type {
  GlobeMapHandle,
  GlobeStyleMode,
} from "@/components/globe/globe-canvas";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GlobeCanvas = dynamic(() => import("@/components/globe/globe-canvas"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center bg-[#030708]">
      <div className="text-center">
        <Globe2 className="mx-auto h-6 w-6 text-white/25" />
        <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.22em] text-white/35">
          Loading globe
        </p>
      </div>
    </div>
  ),
});

type ObjectUrls = Record<string, { thumb: string; display: string }>;
type PendingUrls = Record<string, string>;

function isManualPlacement(photo: PhotoRecord): boolean {
  return photo.placement === "manual" || photo.placement === "time-cluster";
}

function isDebugGlobe(): boolean {
  if (typeof window === "undefined") return false;
  if (process.env.NEXT_PUBLIC_GLOBE_DEBUG === "1") return true;
  return new URLSearchParams(window.location.search).get("e2e") === "1";
}

type StorageCounts = {
  total: number;
  thumbs: number;
  displays: number;
  hasIndex: boolean;
};

type PipelineInfo = {
  onlineCalls: number;
  dictionaryHits: number;
  fallbacks: number;
};

type LiveScan = {
  stats: ScanStats;
  label: string;
  current: number;
  total: number;
};

declare global {
  interface Window {
    __GLOBE_DEBUG__?: {
      photos: number;
      demo: boolean;
      buckets: Array<{
        id: string;
        label: string;
        count: number;
        cover: boolean;
      }>;
      markers: Array<{
        kind: string;
        id: string;
        count: number;
        title?: string;
        lat: number;
        lng: number;
      }>;
      stats: ScanStats | null;
      liveStats: ScanStats | null;
      zoom: number;
      styleMode: GlobeStyleMode;
      autoRotate: boolean;
      pipeline: PipelineInfo;
      storage: StorageCounts | null;
      demoCountries: number;
      demoDistricts: number;
      pending: number;
      unplacedClusters: number;
      clockOffset: number;
      placeLanguage: PlaceLanguage;
    };
    __GLOBE_MAP__?: GlobeMapHandle;
  }
}

function useObjectUrls() {
  const urlsRef = React.useRef<ObjectUrls>({});
  const [urls, setUrls] = React.useState<ObjectUrls>({});
  const add = React.useCallback((next: ObjectUrls) => {
    Object.entries(next).forEach(([id]) => {
      const previous = urlsRef.current[id];
      if (previous) {
        URL.revokeObjectURL(previous.thumb);
        URL.revokeObjectURL(previous.display);
      }
    });
    urlsRef.current = { ...urlsRef.current, ...next };
    setUrls(urlsRef.current);
  }, []);
  const remove = React.useCallback((ids: Set<string>) => {
    if (!ids.size) return;
    for (const id of ids) {
      const previous = urlsRef.current[id];
      if (!previous) continue;
      URL.revokeObjectURL(previous.thumb);
      if (previous.display !== previous.thumb) {
        URL.revokeObjectURL(previous.display);
      }
      delete urlsRef.current[id];
    }
    setUrls({ ...urlsRef.current });
  }, []);
  const reset = React.useCallback(() => {
    Object.values(urlsRef.current).forEach((entry) => {
      URL.revokeObjectURL(entry.thumb);
      if (entry.display !== entry.thumb) URL.revokeObjectURL(entry.display);
    });
    urlsRef.current = {};
    setUrls({});
  }, []);
  React.useEffect(
    () => () => {
      Object.values(urlsRef.current).forEach((entry) => {
        URL.revokeObjectURL(entry.thumb);
        if (entry.display !== entry.thumb) URL.revokeObjectURL(entry.display);
      });
      urlsRef.current = {};
    },
    [],
  );
  return { urls, add, remove, reset };
}

function statusText(stats?: ScanStats | null) {
  if (!stats) return "";
  return `📸 已扫描 ${stats.scanned} 张 · 📍 成功定位 ${stats.located} 张 · ⚪ 忽略无定位 ${stats.ignored} 张`;
}

function derivedStats(photoCount: number): ScanStats {
  return {
    ...EMPTY_SCAN_STATS,
    scanned: photoCount,
    located: photoCount,
  };
}

async function createUrlsForPhotos(
  photos: PhotoRecord[],
): Promise<ObjectUrls> {
  const next: ObjectUrls = {};
  const batchSize = 8;
  for (let start = 0; start < photos.length; start += batchSize) {
    const batch = photos.slice(start, start + batchSize);
    await Promise.all(
      batch.map(async (photo) => {
        const blobs = await getGlobePhotoBlobs(photo.id);
        if (!blobs.thumb) return;
        next[photo.id] = {
          thumb: URL.createObjectURL(blobs.thumb),
          display: URL.createObjectURL(blobs.display ?? blobs.thumb),
        };
      }),
    );
    await yieldToMainThread();
  }
  return next;
}

export function GlobeClient() {
  const mapApi = React.useRef<GlobeMapHandle | null>(null);
  const {
    urls,
    add: addUrls,
    remove: removeUrls,
    reset: resetUrls,
  } = useObjectUrls();
  const [photos, setPhotos] = React.useState<PhotoRecord[]>(demoPhotos);
  const [isDemo, setIsDemo] = React.useState(true);
  const [albumReady, setAlbumReady] = React.useState(false);
  const [buckets, setBuckets] = React.useState<AlbumBucket[]>([]);
  const [pipeline, setPipeline] = React.useState<PipelineInfo>({
    onlineCalls: 0,
    dictionaryHits: 0,
    fallbacks: 0,
  });
  const [view, setView] = React.useState({ zoom: 2.1, lng: 58, lat: 27 });
  const [styleMode, setStyleMode] = React.useState<GlobeStyleMode>("satellite");
  const [autoRotate, setAutoRotate] = React.useState(false);
  const [stats, setStats] = React.useState<ScanStats | null>(null);
  const [liveScan, setLiveScan] = React.useState<LiveScan | null>(null);
  const [scanning, setScanning] = React.useState(false);
  const [resolving, setResolving] = React.useState(false);
  const [originals, setOriginals] = React.useState<Record<string, File>>({});
  const [drawerBucket, setDrawerBucket] = React.useState<AlbumBucket | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [lightbox, setLightbox] = React.useState<{
    photos: PhotoRecord[];
    index: number;
  } | null>(null);
  const [clearOpen, setClearOpen] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);
  const [dragOver, setDragOver] = React.useState(false);
  const [storage, setStorage] = React.useState<StorageCounts | null>(null);
  const [pending, setPending] = React.useState<PendingRecord[]>([]);
  const [pendingUrls, setPendingUrls] = React.useState<PendingUrls>({});
  const pendingUrlsRef = React.useRef<PendingUrls>({});
  pendingUrlsRef.current = pendingUrls;
  const [placeLang, setPlaceLang] = React.useState<PlaceLanguage>("en");
  const [clockOffset, setClockOffset] = React.useState(0);
  const [unplacedClusters, setUnplacedClusters] = React.useState<
    UnplacedCluster[]
  >([]);
  const [assigningCluster, setAssigningCluster] = React.useState<string | null>(
    null,
  );
  const dirInputRef = React.useRef<HTMLInputElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const dragDepth = React.useRef(0);
  const drawerTimer = React.useRef(0);
  const buildToken = React.useRef(0);
  const operationGeneration = React.useRef(0);
  const photosRef = React.useRef(photos);
  photosRef.current = photos;

  React.useEffect(() => {
    dirInputRef.current?.setAttribute("webkitdirectory", "");
    dirInputRef.current?.setAttribute("directory", "");
  }, []);

  const refreshStorage = React.useCallback(async () => {
    const counts = await countGlobeStoredKeys();
    setStorage(counts);
    return counts;
  }, []);

  const refreshPendingUrls = React.useCallback(
    (items: PendingRecord[]) => {
      Object.values(pendingUrlsRef.current).forEach((url) =>
        URL.revokeObjectURL(url),
      );
      const next: PendingUrls = {};
      for (const item of items) {
        if (item.thumb) next[item.fingerprint] = URL.createObjectURL(item.thumb);
      }
      pendingUrlsRef.current = next;
      setPendingUrls(next);
    },
    [],
  );

  const removePendingUrls = React.useCallback((ids: Set<string>) => {
    if (!ids.size) return;
    const next = { ...pendingUrlsRef.current };
    for (const id of ids) {
      const url = next[id];
      if (url) URL.revokeObjectURL(url);
      delete next[id];
    }
    pendingUrlsRef.current = next;
    setPendingUrls(next);
  }, []);

  React.useEffect(
    () => () => {
      Object.values(pendingUrlsRef.current).forEach((url) =>
        URL.revokeObjectURL(url),
      );
      pendingUrlsRef.current = {};
    },
    [],
  );

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await loadPlaceLanguage();
      if (!cancelled && stored) {
        setPlaceLang(stored);
        setPlaceLanguage(stored);
      } else if (!cancelled) {
        setPlaceLanguage("en");
      }
      const offset = await loadClockOffset();
      if (!cancelled && offset) setClockOffset(offset);

      const items = await loadPendingPhotos();
      if (cancelled || !items.length) return;
      setPending(items);
      refreshPendingUrls(items);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshPendingUrls]);

  const handleMapReady = React.useCallback((handle: GlobeMapHandle) => {
    mapApi.current = handle;
    if (isDebugGlobe()) window.__GLOBE_MAP__ = handle;
  }, []);

  React.useEffect(
    () => () => {
      if (isDebugGlobe() && window.__GLOBE_MAP__ === mapApi.current) {
        delete window.__GLOBE_MAP__;
      }
      mapApi.current = null;
    },
    [],
  );

  const resolveThumb = React.useCallback(
    (photo: PhotoRecord) => urls[photo.id]?.thumb ?? photo.remoteSrc,
    [urls],
  );
  const resolveDisplay = React.useCallback(
    (photo: PhotoRecord) => urls[photo.id]?.display ?? photo.remoteSrc,
    [urls],
  );

  const statsSummary = React.useMemo(() => albumStats(photos), [photos]);

  /* ---------------- restore from IndexedDB ---------------- */
  React.useEffect(() => {
    let cancelled = false;
    const generation = operationGeneration.current;
    (async () => {
      try {
        const footprint = await loadGlobeFootprint();
        if (generation !== operationGeneration.current) return;
        if (cancelled) return;
        if (footprint?.photos.length) {
          const nextUrls = await createUrlsForPhotos(footprint.photos);
          if (cancelled) {
            Object.values(nextUrls).forEach((entry) => {
              URL.revokeObjectURL(entry.thumb);
              URL.revokeObjectURL(entry.display);
            });
            return;
          }
          addUrls(nextUrls);
          setPhotos(footprint.photos);
          setStats(footprint.stats ?? derivedStats(footprint.photos.length));
          setIsDemo(false);
        } else {
          setPhotos(demoPhotos);
          setIsDemo(true);
          setStats(null);
        }
      } catch {
        if (!cancelled && generation === operationGeneration.current) {
          setPhotos(demoPhotos);
          setIsDemo(true);
        }
      } finally {
        if (!cancelled) {
          setAlbumReady(true);
          if (generation === operationGeneration.current) void refreshStorage();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addUrls, refreshStorage]);

  /* ---------------- two-stage clustering → albums ---------------- */
  React.useEffect(() => {
    let cancelled = false;
    const token = buildToken.current + 1;
    buildToken.current = token;
    setPlaceLanguage(placeLang);
    if (!photos.length) {
      setBuckets([]);
      setUnplacedClusters(
        pending.length
          ? planPendingPlacement([], pending).clusters
          : [],
      );
      return;
    }
    setResolving(true);
    buildAlbumBuckets(photos, {
      resolveCover: (photo) => urls[photo.id]?.thumb ?? photo.remoteSrc,
      allowOnline: !isDemo,
    })
      .then(async (result) => {
        if (cancelled || token !== buildToken.current) return;
        setBuckets(result.buckets);
        setPipeline({
          onlineCalls: result.onlineCalls,
          dictionaryHits: result.dictionaryHits,
          fallbacks: result.fallbacks,
        });
        const changed =
          result.photos.length !== photos.length ||
          result.photos.some((photo, index) => {
            const previous = photos[index];
            return (
              !previous ||
              previous.id !== photo.id ||
              previous.city !== photo.city ||
              previous.country !== photo.country ||
              previous.geocodeSource !== photo.geocodeSource
            );
          });
        if (changed) setPhotos(result.photos);

        // Time-cluster absorption for GPS-less camera photos.
        if (pending.length) {
          const plan = planPendingPlacement(result.photos, pending);
          const placedIds = new Set(
            plan.placed.map((placement) => placement.fingerprint),
          );
          const successfullyPlaced = new Set<string>();
          const absorbed: PhotoRecord[] = [];
          const absorbedUrls: ObjectUrls = {};
          for (const placement of plan.placed) {
            const record = pending.find(
              (item) => item.fingerprint === placement.fingerprint,
            );
            if (!record?.thumb) continue;
            const photo: PhotoRecord = {
              id: record.fingerprint,
              fingerprint: record.fingerprint,
              fileName: record.fileName,
              fileSize: record.fileSize,
              lastModified: record.lastModified,
              lat: placement.lat,
              lng: placement.lng,
              takenAt: record.takenAt,
              camera: record.camera,
              width: record.width,
              height: record.height,
              place: record.place,
              city: placement.city,
              country: placement.country,
              geocodeSource: "cache",
              source: "local",
              demo: false,
              placement: "auto-day",
              thumbKey: `${record.fingerprint}:thumb`,
              displayKey: `${record.fingerprint}:display`,
            };
            if (!isDemo) await putGlobePhoto(photo, record.thumb);
            successfullyPlaced.add(photo.id);
            absorbed.push(photo);
            const url = pendingUrls[record.fingerprint];
            if (url) absorbedUrls[photo.id] = { thumb: url, display: url };
          }
          setUnplacedClusters(plan.clusters);
          if (successfullyPlaced.size) {
            const remaining = pending.filter(
              (item) => !successfullyPlaced.has(item.fingerprint),
            );
            // Absorbed records may already be present: once a GPS-less photo
            // has been absorbed it gains coordinates and therefore becomes an
            // anchor for the next run, so re-importing the same file would
            // otherwise append a second copy (photos=2 -> 4).
            const merged = [...result.photos];
            const seen = new Set(
              merged.map((photo) => photo.fingerprint ?? photo.id),
            );
            for (const photo of absorbed) {
              const key = photo.fingerprint ?? photo.id;
              if (seen.has(key)) continue;
              seen.add(key);
              merged.push(photo);
            }
            addUrls(absorbedUrls);
            setPending(remaining);
            setPhotos(merged);
            if (!isDemo) {
              void removePendingPhotos([...successfullyPlaced]);
              void saveGlobeIndex(merged, stats ?? undefined);
            }
          }
        } else {
          setUnplacedClusters([]);
        }
      })
      .catch(() => {
        if (!cancelled) setBuckets([]);
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    photos,
    urls,
    isDemo,
    placeLang,
    pending,
    clockOffset,
    pendingUrls,
    addUrls,
  ]);

  const clusterIndex = React.useMemo(
    () => createClusterIndex(buckets),
    [buckets],
  );
  const markers = React.useMemo(
    () => clusterIndex.getMarkers(view.zoom),
    [clusterIndex, view.zoom],
  );

  const onViewChange = React.useCallback(
    (next: { zoom: number; lng: number; lat: number }) => {
      setView((current) =>
        Math.abs(current.zoom - next.zoom) < 0.005
          ? current
          : { zoom: next.zoom, lng: next.lng, lat: next.lat },
      );
    },
    [],
  );

  /* ---------------- debug bridge for the e2e suite ---------------- */
  React.useEffect(() => {
    if (!isDebugGlobe()) return;
    window.__GLOBE_DEBUG__ = {
      photos: photos.length,
      demo: isDemo,
      buckets: buckets.map((bucket) => ({
        id: bucket.id,
        label: bucket.label,
        count: bucket.count,
        cover: Boolean(bucket.cover),
      })),
      markers: markers.map((marker) => ({
        kind: marker.kind,
        id: marker.id,
        count: marker.kind === "cluster" ? marker.count : marker.bucket.count,
        title: marker.kind === "cluster" ? marker.title : marker.bucket.label,
        lat: marker.lat,
        lng: marker.lng,
      })),
      stats,
      liveStats: liveScan?.stats ?? null,
      zoom: view.zoom,
      styleMode,
      autoRotate,
      pipeline,
      storage,
      demoCountries: DEMO_COUNTRY_COUNT,
      demoDistricts: DEMO_DISTRICT_COUNT,
      pending: pending.length,
      unplacedClusters: unplacedClusters.length,
      clockOffset,
      placeLanguage: placeLang,
    };
    return () => {
      delete window.__GLOBE_DEBUG__;
    };
  }, [
    autoRotate,
    buckets,
    isDemo,
    liveScan,
    markers,
    photos.length,
    pipeline,
    stats,
    storage,
    styleMode,
    view.zoom,
    pending.length,
    unplacedClusters.length,
    clockOffset,
    placeLang,
  ]);

  /* ---------------- drawer / lightbox ---------------- */
  const openBucket = React.useCallback((bucket: AlbumBucket) => {
    window.clearTimeout(drawerTimer.current);
    setDrawerBucket(bucket);
    setDrawerOpen(true);
    setLightbox(null);
    mapApi.current?.focusAlbum(bucket.lng, bucket.lat);
  }, []);

  const closeDrawer = React.useCallback(() => {
    setDrawerOpen(false);
    mapApi.current?.clearPadding();
    window.clearTimeout(drawerTimer.current);
    drawerTimer.current = window.setTimeout(() => setDrawerBucket(null), 460);
  }, []);

  React.useEffect(
    () => () => window.clearTimeout(drawerTimer.current),
    [],
  );

  const handleClusterActivate = React.useCallback((_marker: GlobeMarker) => {
    setDrawerOpen(false);
    setDrawerBucket(null);
    setLightbox(null);
    mapApi.current?.clearPadding();
  }, []);

  function openPhoto(photo: PhotoRecord, ordered: PhotoRecord[]) {
    const index = Math.max(
      0,
      ordered.findIndex((entry) => entry.id === photo.id),
    );
    setLightbox({ photos: ordered, index });
  }

  function closeLightbox() {
    setLightbox(null);
  }

  function changeLightboxIndex(index: number) {
    setLightbox((current) => (current ? { ...current, index } : null));
  }

  /* ---------------- import pipeline ---------------- */
  async function importFiles(input: File[]) {
    if (scanning) return;
    const candidates = input.filter(
      (file) => isSupportedFile(file) && !file.name.startsWith("."),
    );
    if (!candidates.length) {
      toast.error("没有找到支持的图片", {
        description: "支持 JPG / JPEG / PNG / WEBP / HEIC，隐藏文件会自动忽略。",
      });
      return;
    }

    setScanning(true);
    setLiveScan({
      stats: { ...EMPTY_SCAN_STATS },
      label: "准备扫描",
      current: 0,
      total: candidates.length,
    });
    const generation = ++operationGeneration.current;
    setLightbox(null);
    setDrawerOpen(false);
    setDrawerBucket(null);
    window.clearTimeout(drawerTimer.current);

    const importedUrls: ObjectUrls = {};
    try {
      let base: PhotoRecord[] = [];
      if (isDemo) {
        const persisted = await loadGlobeFootprint();
        if (generation !== operationGeneration.current) return;
        base = persisted?.photos ?? [];
        if (base.length) {
          const baseUrls = await createUrlsForPhotos(base);
          addUrls(baseUrls);
        }
      } else {
        base = photosRef.current.filter((photo) => !photo.demo);
      }

      const result = await scanPhotoFiles(candidates, {
        onProgress: (progress) => {
          setLiveScan({
            stats: progress.stats,
            label: progress.label,
            current: progress.current,
            total: progress.total,
          });
        },
      });
      candidates.length = 0;

      if (!result.photos.length) {
        if (generation !== operationGeneration.current) return;
        setStats(result.stats);
        setLiveScan(null);
        if (result.pending.length) {
          const records: PendingRecord[] = result.pending.map((item) => ({
            fingerprint: item.fingerprint,
            fileName: item.fileName,
            fileSize: item.fileSize,
            lastModified: item.lastModified,
            takenAt: item.takenAt,
            camera: item.camera,
            width: item.width,
            height: item.height,
            place: item.place,
            thumb: item.thumb,
          }));
          const byFingerprint = new Map(
            pending.map((item) => [item.fingerprint, item]),
          );
          for (const record of records) {
            byFingerprint.set(record.fingerprint, record);
          }
          const mergedPending = [...byFingerprint.values()];
          setPending(mergedPending);
          refreshPendingUrls(mergedPending);
          setUnplacedClusters(
            planPendingPlacement([], mergedPending).clusters,
          );
          await savePendingPhotos(mergedPending);
          toast.message(`已保留 ${records.length} 张无 GPS 相机照片`, {
            description: "在左下角「待落位相机照片」输入拍摄地即可一键落位。",
          });
          return;
        }
        toast.error("没有照片含可读取的 GPS 信息", {
          description: `已扫描 ${result.stats.scanned} 张，${result.stats.failed} 张解码失败。`,
        });
        return;
      }

      // Thumbnail URLs render album covers during clustering. 1280px previews
      // are generated later, only for the first 8 frames of each album.
      result.photos.forEach(({ photo, thumb }) => {
        const thumbUrl = URL.createObjectURL(thumb);
        importedUrls[photo.id] = { thumb: thumbUrl, display: thumbUrl };
      });

      setLiveScan({
        stats: result.stats,
        label: "两阶段聚类 · 解析城市与行政区",
        current: result.photos.length,
        total: result.photos.length,
      });

      const baseByKey = new Map(
        base.map((photo) => [photo.fingerprint ?? photo.id, photo]),
      );
      const merged = [...base];
      const updatedIds = new Set<string>();
      let added = 0;
      let updated = 0;
      for (const entry of result.photos) {
        const key = entry.photo.fingerprint ?? entry.photo.id;
        const existing = baseByKey.get(key);
        if (existing) {
          const index = merged.findIndex(
            (photo) => (photo.fingerprint ?? photo.id) === key,
          );
          if (index >= 0) merged[index] = entry.photo;
          updated += 1;
          updatedIds.add(entry.photo.id);
        } else {
          merged.push(entry.photo);
          added += 1;
        }
      }

      const built = await buildAlbumBuckets(merged, {
        resolveCover: (photo) =>
          importedUrls[photo.id]?.thumb ??
          urls[photo.id]?.thumb ??
          photo.remoteSrc,
        allowOnline: !isDemo,
      });
      if (generation !== operationGeneration.current) return;

      // Representative-preview selection: only the first 8 frames of each
      // administrative album get a 1280px preview. The rest use the original
      // File in this session and the 240px thumb after a reload.
      const scannedById = new Map(
        result.photos.map((entry) => [entry.photo.id, entry]),
      );
      const previewSelections: Array<{ photo: PhotoRecord; file: File }> = [];
      const previewIds = new Set<string>();
      built.buckets.forEach((bucket) => {
        if (previewIds.size >= MAX_TOTAL_PREVIEWS) return;
        bucket.photos.slice(0, MAX_PREVIEWS_PER_ALBUM).forEach((photo) => {
          if (previewIds.size >= MAX_TOTAL_PREVIEWS) return;
          if (previewIds.has(photo.id)) return;
          const entry = scannedById.get(photo.id);
          if (!entry) return;
          previewIds.add(photo.id);
          previewSelections.push({ photo, file: entry.file });
        });
      });

      setLiveScan({
        stats: result.stats,
        label:
          previewSelections.length > 0
            ? `生成代表高清预览 · 0/${previewSelections.length}`
            : "准备写入 IndexedDB",
        current: 0,
        total: previewSelections.length,
      });
      const previewResult = await generateDisplayPreviews(previewSelections, {
        concurrency: 3,
        onProgress: (preview) => {
          setLiveScan((current) =>
            current
              ? {
                  ...current,
                  current: preview.current,
                  total: preview.total,
                  label: `生成代表高清预览 · ${preview.current}/${preview.total}${
                    preview.failed ? ` · ${preview.failed} 失败` : ""
                  }`,
                }
              : current,
          );
        },
      });

      for (const entry of result.photos) {
        const display = previewResult.displays.get(entry.photo.id);
        if (!display) continue;
        importedUrls[entry.photo.id] = {
          thumb: importedUrls[entry.photo.id]!.thumb,
          display: URL.createObjectURL(display),
        };
      }

      // Persist 240px thumbs for all photos + 1280px previews for
      // representatives only. Yield between batches to keep the UI smooth.
      for (let start = 0; start < result.photos.length; start += 8) {
        const batch = result.photos.slice(start, start + 8);
        await Promise.all(
          batch.map(({ photo, thumb }) => {
            const display = previewResult.displays.get(photo.id);
            // Fresh non-representative photos: no display operation at all.
            // Updated photos that lost representative status: clear stale key.
            return putGlobePhoto(
              photo,
              thumb,
              display ?? (updatedIds.has(photo.id) ? null : undefined),
            );
          }),
        );
        const written = Math.min(start + batch.length, result.photos.length);
        setLiveScan((current) =>
          current
            ? {
                ...current,
                current: written,
                total: result.photos.length,
                label: `写入 IndexedDB · ${written}/${result.photos.length}`,
              }
            : current,
        );
        await yieldToMainThread();
      }
      const finalStats: ScanStats = {
        ...result.stats,
        added,
        updated,
      };
      await saveGlobeIndex(built.photos, finalStats);
      if (generation !== operationGeneration.current) return;
      addUrls(importedUrls);
      setOriginals((current) => {
        const next = { ...current };
        result.photos.forEach(({ photo, file }) => {
          next[photo.id] = file;
        });
        return next;
      });
      setPhotos(built.photos);
      setStats(finalStats);
      setLiveScan(null);
      setIsDemo(false);
      setDrawerBucket(null);
      setDrawerOpen(false);

      // Persist any camera photos that are still waiting for a location.
      if (result.pending.length) {
        const incoming: PendingRecord[] = result.pending.map((item) => ({
          fingerprint: item.fingerprint,
          fileName: item.fileName,
          fileSize: item.fileSize,
          lastModified: item.lastModified,
          takenAt: item.takenAt,
          camera: item.camera,
          width: item.width,
          height: item.height,
          place: item.place,
          thumb: item.thumb,
        }));
        setPending((current) => {
          const byId = new Map(current.map((item) => [item.fingerprint, item]));
          for (const item of incoming) byId.set(item.fingerprint, item);
          const mergedPending = [...byId.values()];
          void savePendingPhotos(mergedPending);
          refreshPendingUrls(mergedPending);
          return mergedPending;
        });
      }

      await refreshStorage();
      mapApi.current?.reset();
      const hidden = result.stats.skipped;
      toast.success(
        added
          ? `已接入 ${added} 张带坐标的照片`
          : "文件夹已是最新",
        {
          description: [
            updated ? `${updated} 张已更新` : "",
            result.pending.length
              ? `${result.pending.length} 张相机照片待落位（左下角可一键指定）`
              : "",
            hidden ? `${hidden} 个隐藏/无关文件已跳过` : "",
            `${built.buckets.length} 个区域 · 缩略图已存入 IndexedDB`,
            previewResult.displays.size
              ? `${previewResult.displays.size} 张代表高清预览`
              : "",
          ]
            .filter(Boolean)
            .join(" · "),
        },
      );
    } catch (error) {
      const revoked = new Set<string>();
      Object.values(importedUrls).forEach((entry) => {
        for (const url of [entry.thumb, entry.display]) {
          if (revoked.has(url)) continue;
          revoked.add(url);
          URL.revokeObjectURL(url);
        }
      });
      toast.error("导入中断", {
        description: error instanceof Error ? error.message : "未知错误",
      });
    } finally {
      setScanning(false);
      setLiveScan(null);
      if (dirInputRef.current) dirInputRef.current.value = "";
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function changePlaceLanguage(language: PlaceLanguage) {
    if (language === placeLang) return;
    setPlaceLang(language);
    void savePlaceLanguage(language);
    setPlaceLanguage(language);
    // Force a re-resolve in the new language. Demo photos are exempt: their
    // labels are a curated fixed footprint (no lat/lng geocoding involved), and
    // the offline gazetteer only carries Chinese names — clearing them would
    // wipe the demo albums for good on the first switch to English.
    setPhotos((current) =>
      current.map((photo) =>
        photo.demo || isManualPlacement(photo)
          ? photo
          : {
              ...photo,
              city: undefined,
              district: undefined,
              admin: undefined,
              country: undefined,
              countryCode: undefined,
              geocodeSource: undefined,
            },
      ),
    );
  }

  async function assignCluster(
    cluster: UnplacedCluster,
    query: string,
  ): Promise<boolean> {
    if (assigningCluster) return false;
    const generation = operationGeneration.current;
    setAssigningCluster(cluster.id);
    try {
      let hit;
      try {
        hit = await forwardGeocode(query, placeLang);
      } catch (error) {
        if (generation === operationGeneration.current) {
          toast.error(
            error instanceof GeocodeUnavailableError
              ? error.message
              : "地点查询服务暂不可用，请稍后重试",
            { description: `未找到与网络异常的提示已区分：${query}` },
          );
        }
        return false;
      }
      if (!hit) {
        if (generation === operationGeneration.current) {
          toast.error("没有找到这个地点", {
            description: `请换一个更具体的城市 / 国家名：${query}`,
          });
        }
        return false;
      }
      const ids = new Set(cluster.photos.map((photo) => photo.fingerprint));
      const records = pending.filter((item) => ids.has(item.fingerprint));
      if (generation !== operationGeneration.current) return false;
      const nextPhotos: PhotoRecord[] = records.map((item) => ({
        id: item.fingerprint,
        fingerprint: item.fingerprint,
        fileName: item.fileName,
        fileSize: item.fileSize,
        lastModified: item.lastModified,
        lat: hit.lat,
        lng: hit.lng,
        takenAt: item.takenAt,
        camera: item.camera,
        width: item.width,
        height: item.height,
        place: item.place,
        city: hit.city ?? query,
        country: hit.country ?? "",
        geocodeSource: "cache",
        source: "local",
        demo: false,
        placement: "time-cluster",
        thumbKey: `${item.fingerprint}:thumb`,
        displayKey: `${item.fingerprint}:display`,
      }));
      const nextUrls: ObjectUrls = {};
      for (let index = 0; index < records.length; index += 1) {
        const item = records[index]!;
        const photo = nextPhotos[index]!;
        if (item.thumb) await putGlobePhoto(photo, item.thumb);
        const url = pendingUrls[item.fingerprint];
        if (url) nextUrls[photo.id] = { thumb: url, display: url };
      }
      const remaining = pending.filter((item) => !ids.has(item.fingerprint));
      const persisted = isDemo ? await loadGlobeFootprint() : null;
      if (generation !== operationGeneration.current) return false;
      const base = isDemo ? (persisted?.photos ?? []) : photosRef.current;
      const merged = [
        ...base.filter(
          (photo) => !ids.has(photo.fingerprint ?? photo.id),
        ),
        ...nextPhotos,
      ];
      if (!isDemo) {
        await saveGlobeIndex(merged, stats ?? undefined);
        await savePendingPhotos(remaining);
      }
      addUrls(nextUrls);
      setPending(remaining);
      removePendingUrls(ids);
      setUnplacedClusters((current) =>
        current.filter((item) => item.id !== cluster.id),
      );
      setPhotos(merged);
      setIsDemo(false);
      await refreshStorage();
      mapApi.current?.reset();
      toast.success(
        `已把「${cluster.label}」${records.length} 张照片钉到「${query}」`,
        {
          description: isDemo
            ? "演示模式仅在本次预览中落位，不会写入真实相册。"
            : "城市坐标已写入 IndexedDB，地球立即点亮。",
        },
      );
      return true;
    } catch (error) {
      if (generation === operationGeneration.current) {
        toast.error("落位失败", {
          description: error instanceof Error ? error.message : "请稍后重试",
        });
      }
      return false;
    } finally {
      setAssigningCluster(null);
    }
  }

  async function renameBucket(bucket: AlbumBucket) {
    const next = window
      .prompt("修改城市名称（与现有城市同名会自动合并）", bucket.city)
      ?.trim();
    if (!next || next === bucket.city) return;
    const generation = operationGeneration.current;
    const ids = new Set(bucket.photos.map((photo) => photo.id));
    const nextPhotos = photosRef.current.map((photo) =>
      ids.has(photo.id)
        ? {
            ...photo,
            city: next,
            countryCode: undefined,
            district: undefined,
            admin: undefined,
            geocodeSource: "cache" as const,
            placement: "manual" as const,
          }
        : photo,
    );
    setPhotos(nextPhotos);
    if (!isDemo) await saveGlobeIndex(nextPhotos, stats ?? undefined);
    if (generation !== operationGeneration.current) return;
    toast.success(`城市已重命名为「${next}」`, {
      description: isDemo
        ? "演示模式仅预览本次修改，不会写入真实相册。"
        : "照片已批量转移；与已有城市同名时会自动合并。",
    });
  }

  async function rescanAll() {
    if (scanning) return;
    const generation = operationGeneration.current;
    setScanning(true);
    try {
      await clearPlaceCache();
      clearGeocodeMemoryCache();
      if (generation !== operationGeneration.current) return;
      const refreshed: PhotoRecord[] = [];
      for (const photo of photosRef.current) {
        const file = originals[photo.id];
        let meta: Awaited<ReturnType<typeof extractPhotoMeta>> | null = null;
        if (file && !isManualPlacement(photo)) {
          meta = await extractPhotoMeta(file);
        }
        const manual = isManualPlacement(photo);
        refreshed.push({
          ...photo,
          lat: meta?.gps?.lat ?? photo.lat,
          lng: meta?.gps?.lng ?? photo.lng,
          takenAt: meta?.takenAt ?? photo.takenAt,
          camera: meta?.camera ?? photo.camera,
          city: manual ? photo.city : undefined,
          district: manual ? photo.district : undefined,
          admin: manual ? photo.admin : undefined,
          country: manual ? photo.country : undefined,
          countryCode: manual ? photo.countryCode : undefined,
          geocodeSource: manual ? photo.geocodeSource : undefined,
        });
      }
      if (generation !== operationGeneration.current) return;
      setPhotos(refreshed);
      if (!isDemo) await saveGlobeIndex(refreshed, stats ?? undefined);
      if (generation !== operationGeneration.current) return;
      toast.success("已重新扫描定位缓存", {
        description: isDemo
          ? "演示模式仅预览本次结果，不会写入真实相册。"
          : "EXIF GPS / 时间已重新提取，城市名将按最新二分法聚类重算。",
      });
    } finally {
      setScanning(false);
    }
  }

  async function handleDirectoryPicker() {
    if (!supportsDirectoryPicker()) {
      dirInputRef.current?.click();
      return;
    }
    try {
      const files = await pickDirectoryFiles();
      if (files === null) return;
      await importFiles(files);
    } catch (error) {
      toast.error("无法读取系统文件夹", {
        description:
          error instanceof Error
            ? error.message
            : "请改用「选择文件夹」按钮。",
      });
    }
  }

  function loadDemo() {
    operationGeneration.current += 1;
    window.clearTimeout(drawerTimer.current);
    resetUrls();
    setPhotos(demoPhotos);
    setIsDemo(true);
    setStats(null);
    setLiveScan(null);
    setOriginals({});
    setDrawerBucket(null);
    setDrawerOpen(false);
    setLightbox(null);
    mapApi.current?.reset();
    toast.success("演示足迹已加载", {
      description: "24 张本地生成示例照片 · 本地缓存不会被删除。",
    });
  }

  async function clearFootprint() {
    const generation = ++operationGeneration.current;
    setClearing(true);
    try {
      await deleteGlobeFootprint();
      if (generation !== operationGeneration.current) return;
      await clearPendingPhotos();
      if (generation !== operationGeneration.current) return;
      setPending([]);
      removePendingUrls(new Set(Object.keys(pendingUrlsRef.current)));
      resetUrls();
      setOriginals({});
      setPhotos(demoPhotos);
      setIsDemo(true);
      setStats(null);
      setLiveScan(null);
      setDrawerBucket(null);
      setDrawerOpen(false);
      setLightbox(null);
      setClearOpen(false);
      await refreshStorage();
      mapApi.current?.reset();
      toast.success("本地地球足迹已清空", {
        description: "IndexedDB 中的缩略图与元数据已删除，已恢复演示足迹。",
      });
    } catch {
      toast.error("清空失败", { description: "请重试或检查浏览器存储权限。" });
    } finally {
      setClearing(false);
    }
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);
    if (scanning) return;
    void (async () => {
      try {
        const files = await filesFromDataTransfer(event.dataTransfer);
        await importFiles(files);
      } catch {
        toast.error("拖拽读取失败", {
          description: "请改用「选择文件夹」按钮导入。",
        });
      }
    })();
  }

  const currentStats = liveScan?.stats ?? stats;
  const capsuleText = liveScan
    ? statusText(liveScan.stats)
    : isDemo
      ? `📸 演示 ${photos.length} 张 · 📍 ${buckets.length || DEMO_DISTRICT_COUNT} 个区域 · 🌍 ${DEMO_COUNTRY_COUNT} 国`
      : statusText(stats ?? derivedStats(photos.length));
  const activePhoto = lightbox?.photos[lightbox.index] ?? null;

  return (
    <div
      className="globe-shell relative h-[calc(100dvh-4rem)] min-h-[640px] overflow-hidden bg-[#030708] text-white"
      onDragEnter={(event) => {
        if (!event.dataTransfer?.types?.includes("Files")) return;
        dragDepth.current += 1;
        setDragOver(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <GlobeCanvas
        markers={markers}
        styleMode={styleMode}
        autoRotate={autoRotate}
        onAlbumActivate={openBucket}
        onClusterActivate={handleClusterActivate}
        onViewChange={onViewChange}
        onReady={handleMapReady}
      />

      <UnplacedClustersPanel
        clusters={unplacedClusters}
        resolveThumb={(id) => pendingUrls[id]}
        assigning={assigningCluster}
        onAssign={assignCluster}
      />

      {/* masthead */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 max-w-[190px] sm:left-6 sm:top-6 sm:max-w-[330px]">
        <div className="pointer-events-auto rounded-2xl border border-white/10 bg-[#06100e]/62 p-3.5 shadow-float backdrop-blur-xl sm:p-5">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-white/5">
              <Globe2 className="h-3.5 w-3.5 text-[#e07a5f]" strokeWidth={1.5} />
            </span>
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.24em] text-white/40">
                Globe Memories · M05
              </p>
              <p className="text-[10px] text-white/60">纯前端独立沙盒</p>
            </div>
          </div>
          <h1 className="serif mt-3 text-[30px] leading-none tracking-[-0.03em] text-white/95 sm:mt-4 sm:text-[40px]">
            地球相册
          </h1>
          <p className="mt-3 hidden max-w-[280px] text-[10.5px] leading-relaxed text-white/50 sm:block">
            把散落在硬盘里的坐标，重新放回地球表面。本地 EXIF、本地缩略图、
            两阶段城市聚类——照片永远不离开这台电脑。
          </p>
          <div className="mt-3.5 flex items-center gap-3 border-t border-white/10 pt-3">
            <div>
              <p
                className="font-mono text-[16px] tabular-nums text-white/85"
                data-testid="globe-frame-count"
              >
                {photos.length}
                <span className="ml-1 text-[8px] uppercase tracking-wider text-white/35">
                  frames
                </span>
              </p>
            </div>
            <span className="h-5 w-px bg-white/10" />
            <div className="min-w-0">
              <p className="whitespace-nowrap font-mono text-[9px] text-white/60 sm:text-[10px]">
                {statsSummary.districts} 区 · {statsSummary.countries} 国
              </p>
              <p className="mt-0.5 hidden font-mono text-[7px] uppercase tracking-[0.12em] text-white/30 sm:block">
                {formatDateShort(statsSummary.from)} —{" "}
                {formatDateShort(statsSummary.to)}
              </p>
            </div>
            {isDemo ? (
              <span className="ml-auto hidden rounded-full border border-[#e07a5f]/30 bg-[#e07a5f]/10 px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.12em] text-[#ef9b83] sm:inline-flex">
                demo
              </span>
            ) : (
              <span className="ml-auto hidden items-center gap-1 rounded-full border border-[#9ab7a8]/25 bg-[#9ab7a8]/10 px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.12em] text-[#b9d5c8] sm:inline-flex">
                <HardDrive className="h-2.5 w-2.5" />
                local
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-2.5 font-mono text-[6.5px] uppercase tracking-[0.1em] text-white/25">
            <span>2-stage cluster</span>
            <span className="h-0.5 w-0.5 rounded-full bg-white/30" />
            <span>offline dictionary</span>
            <span className="h-0.5 w-0.5 rounded-full bg-white/30" />
            <span>indexeddb</span>
          </div>
          <p
            className="mt-2 text-[9px] leading-relaxed text-white/45 xl:hidden"
            data-testid="globe-scan-stats-mobile"
            aria-live="polite"
          >
            {capsuleText}
          </p>
        </div>
      </div>

      {/* top status capsule */}
      <div className="pointer-events-none absolute left-1/2 top-6 z-20 hidden -translate-x-1/2 xl:block">
        <div
          className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/12 bg-[#06100e]/70 px-4 py-2 shadow-float backdrop-blur-xl"
          data-testid="globe-scan-stats"
          data-state={liveScan ? "scanning" : isDemo ? "demo" : "local"}
          aria-live="polite"
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              liveScan
                ? "animate-pulse bg-[#e07a5f]"
                : isDemo
                  ? "bg-[#e8b478]"
                  : "bg-[#8fc9ae]",
            )}
          />
          <span className="font-mono text-[9px] tracking-[0.04em] text-white/70">
            {capsuleText}
          </span>
          {currentStats && !liveScan ? (
            <span className="border-l border-white/12 pl-2.5 font-mono text-[7.5px] uppercase tracking-[0.08em] text-white/30">
              +{currentStats.added} · ↻{currentStats.updated}
            </span>
          ) : null}
          {resolving && !scanning ? (
            <span className="border-l border-white/12 pl-2.5 font-mono text-[7px] uppercase tracking-[0.12em] text-[#e8b478]">
              聚类中
            </span>
          ) : null}
        </div>
      </div>

      {/* toolbar */}
      <div className="absolute right-3 top-3 z-20 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-1.5 sm:right-6 sm:top-6">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => dirInputRef.current?.click()}
            data-testid="globe-folder"
            className="flex h-9 items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#08120f]/75 px-2.5 text-[10px] text-white/85 shadow-lg backdrop-blur-xl transition-colors hover:border-[#e07a5f]/40 hover:bg-[#0a1512]/92 sm:px-3"
            title={photos.length && !isDemo ? "追加/更新文件夹" : "选择本地照片文件夹"}
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#e07a5f]" />
            <span className="hidden sm:inline">
              {photos.length && !isDemo ? "追加/更新文件夹" : "选择文件夹"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-testid="globe-files"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 bg-[#08120f]/75 text-white/65 shadow-lg backdrop-blur-xl transition-colors hover:text-white"
            title="选择多张照片"
            aria-label="选择多张照片"
          >
            <ImagePlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleDirectoryPicker()}
            data-testid="globe-system-folder"
            className="hidden h-9 w-9 place-items-center rounded-lg border border-white/15 bg-[#08120f]/75 text-white/65 shadow-lg backdrop-blur-xl transition-colors hover:text-white sm:grid"
            title="系统文件夹选择器（showDirectoryPicker）"
            aria-label="系统文件夹选择器"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={loadDemo}
            data-testid="globe-demo"
            className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e07a5f]/30 bg-[#e07a5f]/10 px-2.5 text-[10px] text-[#f4b6a4] shadow-lg backdrop-blur-xl transition-colors hover:bg-[#e07a5f]/18 sm:px-3"
            title="加载演示全球足迹"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">演示足迹</span>
          </button>
          <button
            type="button"
            onClick={() => setClearOpen(true)}
            data-testid="globe-clear"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 bg-[#08120f]/75 text-white/55 shadow-lg backdrop-blur-xl transition-colors hover:border-red-400/30 hover:text-red-300"
            title="清空本地足迹缓存（二次确认）"
            aria-label="清空本地足迹缓存"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div
            className="flex h-8 items-center rounded-lg border border-white/12 bg-[#08120f]/72 p-0.5 shadow-lg backdrop-blur-xl"
            data-testid="globe-lang-toggle"
          >
            <button
              type="button"
              onClick={() => changePlaceLanguage("en")}
              data-testid="globe-lang-en"
              aria-pressed={placeLang === "en"}
              className={cn(
                "flex h-7 items-center rounded-md px-2 font-mono text-[8px] uppercase tracking-[0.08em] transition-colors",
                placeLang === "en"
                  ? "bg-white/12 text-white"
                  : "text-white/40 hover:text-white/75",
              )}
              title="English place names"
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => changePlaceLanguage("zh-CN")}
              data-testid="globe-lang-zh"
              aria-pressed={placeLang === "zh-CN"}
              className={cn(
                "flex h-7 items-center rounded-md px-2 font-mono text-[8px] transition-colors",
                placeLang === "zh-CN"
                  ? "bg-white/12 text-white"
                  : "text-white/40 hover:text-white/75",
              )}
              title="简体中文地名"
            >
              中文
            </button>
          </div>
          <div
            className="flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-[#08120f]/72 px-1.5 shadow-lg backdrop-blur-xl"
            title="相机时钟偏移（±小时），用于修正跨国旅行时差"
          >
            <span className="font-mono text-[7px] uppercase tracking-[0.06em] text-white/35">
              TZ
            </span>
            <input
              type="number"
              value={clockOffset}
              min={-12}
              max={12}
              step={1}
              onChange={(event) => {
                const next = Math.max(
                  -12,
                  Math.min(12, Number(event.target.value) || 0),
                );
                setClockOffset(next);
                void saveClockOffset(next);
                setPhotos((current) => current.map((photo) => ({ ...photo })));
              }}
              data-testid="globe-clock-offset"
              aria-label="相机时钟偏移小时数"
              className="w-8 bg-transparent text-center font-mono text-[9px] text-white/80 focus:outline-none"
            />
            <span className="font-mono text-[7px] text-white/35">h</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void rescanAll();
            }}
            data-testid="globe-rescan"
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/12 bg-[#08120f]/72 text-white/45 shadow-lg backdrop-blur-xl transition-colors hover:text-white"
            title="重新扫描 / 刷新定位缓存"
            aria-label="重新扫描定位缓存"
          >
            <RefreshCw className={cn("h-3 w-3", scanning && "animate-spin")} />
          </button>
          <div className="flex h-8 items-center rounded-lg border border-white/12 bg-[#08120f]/72 p-0.5 shadow-lg backdrop-blur-xl">
            <button
              type="button"
              onClick={() => setStyleMode("satellite")}
              data-testid="globe-style-satellite"
              aria-pressed={styleMode === "satellite"}
              className={cn(
                "flex h-7 items-center gap-1 rounded-md px-2 text-[9px] transition-colors",
                styleMode === "satellite"
                  ? "bg-white/12 text-white"
                  : "text-white/40 hover:text-white/75",
              )}
              title="卫星地球"
            >
              <Satellite className="h-3 w-3" />
              <span className="hidden sm:inline">卫星</span>
            </button>
            <button
              type="button"
              onClick={() => setStyleMode("polar")}
              data-testid="globe-style-polar"
              aria-pressed={styleMode === "polar"}
              className={cn(
                "flex h-7 items-center gap-1 rounded-md px-2 text-[9px] transition-colors",
                styleMode === "polar"
                  ? "bg-white/12 text-white"
                  : "text-white/40 hover:text-white/75",
              )}
              title="极夜暗黑地球"
            >
              <Moon className="h-3 w-3" />
              <span className="hidden sm:inline">极夜</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setAutoRotate((current) => !current)}
            data-testid="globe-auto-rotate"
            aria-pressed={autoRotate}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-[8px] uppercase tracking-[0.08em] shadow-lg backdrop-blur-xl transition-colors",
              autoRotate
                ? "border-[#8fc9ae]/45 bg-[#8fc9ae]/15 text-[#c7e5d6]"
                : "border-white/12 bg-[#08120f]/72 text-white/45 hover:text-white/80",
            )}
            title="自动缓慢自转（交互时暂停）"
          >
            <RotateCw
              className={cn("h-3 w-3", autoRotate && "animate-spin [animation-duration:5s]")}
            />
            <span className="hidden sm:inline">自转</span>
          </button>
          <button
            type="button"
            onClick={() => mapApi.current?.reset()}
            data-testid="globe-reset"
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/12 bg-[#08120f]/72 text-white/45 shadow-lg backdrop-blur-xl transition-colors hover:text-white"
            title="回到全球视角"
            aria-label="回到全球视角"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>

        <input
          ref={dirInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/*"
          className="hidden"
          data-testid="globe-dir-input"
          onChange={(event) => void importFiles(Array.from(event.target.files ?? []))}
        />
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/*"
          className="hidden"
          data-testid="globe-file-input"
          onChange={(event) => void importFiles(Array.from(event.target.files ?? []))}
        />
      </div>

      {/* privacy + map tech */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-20 hidden sm:left-6 sm:bottom-6 sm:block">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-white/10 bg-[#06100e]/55 px-3 py-2 backdrop-blur-xl">
          <ShieldCheck className="h-3 w-3 text-[#9ab7a8]" />
          <span className="font-mono text-[7.5px] uppercase tracking-[0.13em] text-white/40">
            On-device EXIF · IndexedDB · No server upload
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2 px-1 font-mono text-[7px] uppercase tracking-[0.12em] text-white/25">
          <span>Esri Imagery · NASA Blue Marble</span>
          <span className="h-0.5 w-0.5 rounded-full bg-white/30" />
          <span>Natural Earth · Globe</span>
          <span className="h-0.5 w-0.5 rounded-full bg-white/30" />
          <span>{view.zoom.toFixed(1)}z</span>
          <span className="h-0.5 w-0.5 rounded-full bg-white/30" />
          <span>
            {pipeline.dictionaryHits} dict · {pipeline.onlineCalls} api ·{" "}
            {pipeline.fallbacks} offline
          </span>
        </div>
      </div>

      {/* region rail */}
      <div
        className={cn(
          "absolute bottom-10 left-1/2 z-20 w-[calc(100%-1.5rem)] max-w-[700px] -translate-x-1/2 transition-all duration-500 sm:bottom-6 sm:w-[calc(100%-2rem)]",
          drawerOpen && "pointer-events-none opacity-0 lg:opacity-0",
        )}
        data-testid="globe-region-rail"
      >
        <div className="thin-scroll flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
          {buckets.slice(0, 9).map((bucket) => (
            <button
              key={bucket.id}
              type="button"
              aria-label={`打开 ${bucket.label} 相册`}
              onClick={() => openBucket(bucket)}
              className="group flex shrink-0 items-center gap-1.5 rounded-full border border-white/12 bg-[#06100e]/68 py-1 pl-1 pr-2.5 text-[9px] text-white/65 shadow-lg backdrop-blur-xl transition-colors hover:border-[#e07a5f]/45 hover:text-white"
            >
              <span className="relative h-5 w-5 overflow-hidden rounded-full border border-white/25">
                {resolveThumb(bucket.photos[0]!) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolveThumb(bucket.photos[0]!)}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="block h-full w-full bg-[#1b2b25]" />
                )}
              </span>
              {bucket.city}
              <span className="text-white/30">·</span>
              {bucket.district}
              <span className="font-mono text-[7px] text-white/30">
                {bucket.count}
              </span>
            </button>
          ))}
          {!buckets.length ? (
            <span className="rounded-full border border-white/10 bg-[#06100e]/60 px-3 py-1.5 font-mono text-[8px] uppercase tracking-wider text-white/35 backdrop-blur">
              导入带 GPS 的照片开始
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => mapApi.current?.reset()}
            className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/12 bg-[#06100e]/68 text-white/50 shadow-lg backdrop-blur-xl transition-colors hover:text-white"
            title="回到全球视角"
            aria-label="回到全球视角"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>
      </div>

      <AlbumDrawer
        bucket={drawerBucket}
        open={drawerOpen}
        onClose={closeDrawer}
        resolveThumb={resolveThumb}
            onRename={renameBucket}
        onPhotoOpen={openPhoto}
      />

      {activePhoto && lightbox ? (
        <PhotoLightbox
          photos={lightbox.photos}
          index={lightbox.index}
          originals={originals}
          onIndexChange={changeLightboxIndex}
          onClose={closeLightbox}
          resolveDisplay={resolveDisplay}
          resolveThumb={resolveThumb}
        />
      ) : null}

      {/* drag overlay */}
      {dragOver ? (
        <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center bg-[#020605]/72 backdrop-blur-sm">
          <div className="rounded-3xl border-2 border-dashed border-[#e07a5f]/45 bg-[#06100e]/85 px-10 py-9 text-center shadow-float">
            <FolderOpen className="mx-auto h-8 w-8 text-[#e07a5f]" />
            <p className="mt-4 text-[15px] text-white/90">松手导入照片目录</p>
            <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.16em] text-white/35">
              Recursive scan · JPG / PNG / WEBP / HEIC · local only
            </p>
          </div>
        </div>
      ) : null}

      {/* import overlay */}
      {scanning && liveScan ? (
        <div
          className="absolute inset-0 z-40 grid place-items-center bg-[#020605]/68 backdrop-blur-sm"
          data-testid="globe-import-overlay"
        >
          <div className="w-[min(390px,calc(100vw-2rem))] rounded-2xl border border-white/12 bg-[#08120f]/95 p-5 shadow-float">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-[#e07a5f]" />
              <p className="text-[12px] text-white/85">正在构建地球相册</p>
              <span className="ml-auto font-mono text-[8px] text-white/35">
                {liveScan.current}/{liveScan.total}
              </span>
            </div>
            <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#e07a5f] transition-all duration-300"
                style={{
                  width: `${
                    liveScan.total
                      ? Math.max(4, (liveScan.current / liveScan.total) * 100)
                      : 4
                  }%`,
                }}
              />
            </div>
            <p className="mt-2 truncate font-mono text-[8px] uppercase tracking-[0.1em] text-white/35">
              {liveScan.label}
            </p>
            <p className="mt-3 rounded-lg border border-white/8 bg-black/20 px-3 py-2 font-mono text-[8.5px] text-white/60">
              {statusText(liveScan.stats)}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[7px] uppercase tracking-[0.1em] text-white/28">
              <span>+{liveScan.stats.added} 新增</span>
              <span>↻{liveScan.stats.updated} 更新</span>
              <span>◌{liveScan.stats.skipped} 跳过</span>
              <span>✕{liveScan.stats.failed} 失败</span>
            </div>
            <p className="mt-4 border-t border-white/8 pt-3 text-[9px] leading-relaxed text-white/32">
              并发读取 EXIF GPS → 240×240 压缩缩略图 → 网格预聚类 →
              城市/行政区解析 → 写入 IndexedDB。照片不会上传服务器。
            </p>
          </div>
        </div>
      ) : null}

      {!albumReady ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#030708]">
          <div className="text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-white/30" />
            <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.2em] text-white/30">
              读取本地地球足迹
            </p>
          </div>
        </div>
      ) : null}

      <Dialog open={clearOpen} onOpenChange={setClearOpen}>
        <DialogContent className="border-white/10 bg-[#0a1411] text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white">
              <CloudOff className="h-4 w-4 text-[#e07a5f]" />
              清空本地地球足迹？
            </DialogTitle>
            <DialogDescription className="text-white/50">
              IndexedDB 中的{" "}
              <span className="font-mono text-white/75">
                {storage?.thumbs ?? photos.filter((photo) => !photo.demo).length}
              </span>{" "}
              张缩略图、展示图与全部坐标元数据会被删除，页面恢复为 24
              张演示足迹。原始照片文件不会被修改。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-white/60 hover:bg-white/5 hover:text-white"
              onClick={() => setClearOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              loading={clearing}
              onClick={() => void clearFootprint()}
            >
              确认清空并恢复演示
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* hidden privacy hint for tests / screen readers */}
      <span className="sr-only">
        照片与缩略图仅保存在浏览器 IndexedDB，不上传服务器；此页面不读取行程
        Store。
      </span>
    </div>
  );
}
