import { createHash } from "node:crypto";
import sharp from "sharp";

import { AppError } from "../../../shared/errors";

import {
  buildDesignContext,
} from "../../templates/services/design-context.service";

import {
  getSavedFlyerDesignDetails,
  isDesignSourceCurrent,
} from "../../templates/services/flyer-design-storage.service";

import {
  downloadFlyerAsset,
} from "../../flyer-assets/services/flyer-asset.service";

import type {
  FlyerRenderContext,
  RenderAsset,
} from "../types/render-context.types";

const MAX_RENDER_ASSET_BYTES = 50 * 1024 * 1024;

export async function buildFlyerRenderContext(
  projectId: string,
  draftId: string,
  designId: string,
): Promise<FlyerRenderContext> {
  const details = await getSavedFlyerDesignDetails(
    projectId,
    draftId,
    designId,
  );

  if (details.isStale) {
    throw new AppError(
      "The selected design is outdated. Generate a new design.",
      409,
    );
  }

  const designPlan = details.design.designPlan;

  if (!details.design.validation.canProceedToRendering) {
    throw new AppError(
      "The selected design has unresolved validation errors.",
      422,
    );
  }

  const source = await buildDesignContext(
    projectId,
    draftId,
  );

  if (!isDesignSourceCurrent(designPlan, source)) {
    throw new AppError(
      "Flyer content or assets have changed.",
      409,
    );
  }

  const requiredAssetIds = new Set<string>();

  for (const page of designPlan.pages) {
    if (page.background.type === "image") {
      requiredAssetIds.add(page.background.assetId);
    }

    for (const block of page.blocks) {
      if (block.type === "image") {
        requiredAssetIds.add(block.assetId);
      }

      if (block.style?.background?.type === "image") {
        requiredAssetIds.add(
          block.style.background.assetId,
        );
      }

      if (
        block.type === "decoration" &&
        block.fill.type === "image"
      ) {
        requiredAssetIds.add(block.fill.assetId);
      }
    }
  }

  const assets: Record<string, RenderAsset> =
    Object.create(null);

  let totalBytes = 0;

  for (const assetId of requiredAssetIds) {
    const metadata = source.assets.find(
      (asset) => asset.assetId === assetId,
    );

    if (!metadata) {
      throw new AppError(
        `Required image ${assetId} was not found.`,
        409,
      );
    }

    const downloaded = await downloadFlyerAsset(
      projectId,
      draftId,
      assetId,
    );

    const hash = createHash("sha256")
      .update(downloaded.buffer)
      .digest("hex");

    if (hash !== metadata.contentHash) {
      throw new AppError(
        `Image ${assetId} changed during preparation.`,
        409,
      );
    }

    const normalized = await sharp(downloaded.buffer, {
      limitInputPixels: 40_000_000,
    })
      .rotate()
      .png()
      .toBuffer();

    totalBytes += normalized.length;

    if (totalBytes > MAX_RENDER_ASSET_BYTES) {
      throw new AppError(
        "Rendering assets exceed the permitted memory limit.",
        413,
      );
    }

    assets[assetId] = {
      assetId,
      dataUrl:
        `data:image/png;base64,${normalized.toString("base64")}`,
      contentHash: hash,
      widthPx: metadata.widthPx,
      heightPx: metadata.heightPx,
    };
  }

  return {
    projectId,
    draftId,
    designId,
    source,
    designPlan,
    assets,
    reviewRequired: true,
    preparedAt: new Date().toISOString(),
  };
}