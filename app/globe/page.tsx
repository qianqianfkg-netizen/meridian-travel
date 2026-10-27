import type { Metadata } from "next";
import { GlobeClient } from "@/components/globe/globe-client";

export const metadata: Metadata = {
  title: "地球相册",
  description:
    "纯前端独立沙盒：本地目录/拖拽导入、EXIF GPS、240px 缩略图、两阶段城市聚类与 3D 地球相册。",
};

export default function GlobePage() {
  return <GlobeClient />;
}
