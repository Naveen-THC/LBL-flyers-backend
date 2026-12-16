import { AppError } from "../../../shared/errors";

import type {
  DesignBackground,
  DesignBorder,
  DesignShadow,
  DesignTextStyle,
  DesignElementStyle,
} from "../../templates/schemas/design-system.schema";

import type { FlyerRenderContext } from "../types/render-context.types";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mm(value: number): string {
  return `${value}mm`;
}

function rgba(hex: string, opacity: number): string {
  const value = hex.replace("#", "");

  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);

  return `rgba(${r},${g},${b},${opacity})`;
}

function getAssetUrl(context: FlyerRenderContext, assetId: string): string {
  const asset = context.assets[assetId];

  if (!asset) {
    throw new AppError(`Rendering asset ${assetId} is missing.`, 409);
  }

  return asset.dataUrl;
}

function borderCss(border: DesignBorder | null): string {
  if (!border) return "";

  return `
    border:${mm(border.width)} ${border.style} ${border.color};
    border-radius:
      ${mm(border.radius.topLeft)}
      ${mm(border.radius.topRight)}
      ${mm(border.radius.bottomRight)}
      ${mm(border.radius.bottomLeft)};
  `;
}

function shadowCss(shadow: DesignShadow | null): string {
  if (!shadow) return "";

  return `
    box-shadow:
      ${mm(shadow.offsetX)}
      ${mm(shadow.offsetY)}
      ${mm(shadow.blur)}
      ${mm(shadow.spread)}
      ${rgba(shadow.color, shadow.opacity)};
  `;
}

function backgroundHtml(
  background: DesignBackground | null,
  context: FlyerRenderContext,
): string {
  if (!background) return "";

  if (background.type === "solid") {
    return `
      <div class="background-layer"
        style="background:${background.color}">
      </div>
    `;
  }

  if (background.type === "gradient") {
    const gradient = background.gradient;

    const stops = gradient.stops
      .map((stop) => `${rgba(stop.color, stop.opacity)} ${stop.position}%`)
      .join(",");

    const css =
      gradient.type === "linear"
        ? `linear-gradient(${gradient.angle}deg,${stops})`
        : `radial-gradient(ellipse at ${gradient.centerX}% ${gradient.centerY}%,${stops})`;

    return `
      <div class="background-layer"
        style="background:${css}">
      </div>
    `;
  }

  const url = getAssetUrl(context, background.assetId);

  return `
    <div class="background-layer"
      style="background:${background.fallbackColor}">
      <img
        src="${url}"
        alt=""
        style="
          width:100%;
          height:100%;
          object-fit:${background.objectFit};
          object-position:
            ${background.positionX}%
            ${background.positionY}%;
          opacity:${background.opacity};
        "
      />
      ${
        background.overlayColor
          ? `<div style="
      position:absolute;
      inset:0;
      z-index:1;
      pointer-events:none;
      background:${rgba(background.overlayColor, background.overlayOpacity)};
    "></div>`
          : ""
      }
    </div>
  `;
}

function textCss(style: DesignTextStyle): string {
  return `
    font-family:'${style.fontFamily}',sans-serif;
    font-size:${style.fontSize}pt;
    font-weight:${style.fontWeight};
    font-style:${style.fontStyle};
    line-height:${style.lineHeight};
    letter-spacing:${style.letterSpacing}pt;
    color:${style.color};
    text-align:${style.textAlign};
    text-decoration:${style.textDecoration};
    white-space:pre-wrap;
    overflow-wrap:anywhere;
  `;
}

function verticalAlignment(style: DesignTextStyle): string {
  if (style.verticalAlign === "middle") {
    return "center";
  }

  if (style.verticalAlign === "bottom") {
    return "flex-end";
  }

  return "flex-start";
}

function elementCss(style: DesignElementStyle | null): string {
  if (!style) return "";

  const padding = style.padding;

  return `
    ${borderCss(style.border)}
    ${shadowCss(style.shadow)}

    ${
      padding
        ? `padding:
          ${mm(padding.top)}
          ${mm(padding.right)}
          ${mm(padding.bottom)}
          ${mm(padding.left)};`
        : ""
    }
  `;
}

function renderText(value: string, style: DesignTextStyle): string {
  return `
    <div class="text-container"
      style="justify-content:${verticalAlignment(style)}">
      <div style="${textCss(style)}">${escapeHtml(value)}</div>
    </div>
  `;
}

type RenderBlock =
  FlyerRenderContext["designPlan"]["pages"][number]["blocks"][number];

function renderBlock(
  block: RenderBlock,
  pageNumber: number,
  context: FlyerRenderContext,
): string {
  const typography = context.designPlan.designSystem.typography;

  const product = context.source.product;

  let content = "";
  let additionalCss = "";
  let isText = false;

  switch (block.type) {
    case "product_name":
      isText = true;

      content = renderText(
        product.productName,
        block.textStyle ?? typography.productName,
      );
      break;

    case "headline":
      isText = true;

      content = renderText(
        product.headline,
        block.textStyle ?? typography.headline,
      );
      break;

    case "subheadline":
      isText = true;

      content = renderText(
        product.subheadline,
        block.textStyle ?? typography.subheadline,
      );
      break;

    case "disclaimer":
      isText = true;

      content = renderText(
        product.disclaimer,
        block.textStyle ?? typography.disclaimer,
      );
      break;

    case "page_number": {
      isText = true;

      let value = String(pageNumber);

      if (block.format === "page_number") {
        value = `Page ${pageNumber}`;
      }

      if (block.format === "number_of_total") {
        value = `${pageNumber} / ${context.designPlan.pages.length}`;
      }

      content = renderText(value, block.textStyle ?? typography.pageNumber);

      break;
    }

    case "section": {
      isText = true;

      const section = context.source.sections.find(
        (item) => item.sectionIndex === block.sectionIndex,
      );

      if (!section) {
        throw new AppError(`Section ${block.sectionIndex} was not found.`, 409);
      }

      content = `
  <div style="
    ${textCss(block.headingStyle ?? typography.sectionHeading)}
    margin-bottom:${mm(block.headingGap)};
  ">${escapeHtml(section.heading)}</div>

  <div style="${textCss(
    block.bodyStyle ?? typography.body,
  )}">${escapeHtml(section.content)}</div>
`;

      break;
    }

    case "image": {
      const style =
        block.imageStyle ?? context.designPlan.designSystem.imageStyle;

      content = `
        <img
          src="${getAssetUrl(context, block.assetId)}"
          alt=""
          style="
            display:block;
            width:100%;
            height:100%;
            object-fit:${style.objectFit};
            object-position:
              ${style.positionX}%
              ${style.positionY}%;
            ${borderCss(style.border)}
            ${shadowCss(style.shadow)}
          "
        />
      `;

      break;
    }

    case "decoration": {
      switch (block.shape) {
        case "circle":
        case "ellipse":
          additionalCss = "border-radius:50%;";
          break;

        case "rounded_rectangle":
          additionalCss = "border-radius:3mm;";
          break;

        case "triangle":
          additionalCss = "clip-path:polygon(50% 0%,100% 100%,0% 100%);";
          break;

        case "diamond":
          additionalCss = "clip-path:polygon(50% 0%,100% 50%,50% 100%,0% 50%);";
          break;

        case "polygon":
          additionalCss = `
            clip-path:polygon(
              ${block.points
                ?.map((point) => `${point.x}% ${point.y}%`)
                .join(",")}
            );
          `;
          break;
      }

      content = backgroundHtml(block.fill, context);

      break;
    }
  }

  return `
    <div
      class="flyer-block"
      data-block-id="${escapeHtml(block.id)}"
      data-text="${isText}"
      style="
        left:${mm(block.position.x)};
        top:${mm(block.position.y)};
        width:${mm(block.position.width)};
        height:${mm(block.position.height)};
        z-index:${block.zIndex};
        opacity:${block.opacity};
        transform:rotate(${block.rotation}deg);
        ${elementCss(block.style)}
        ${additionalCss}
      "
    >
      ${backgroundHtml(block.style?.background ?? null, context)}

      <div class="block-content">
        ${content}
      </div>
    </div>
  `;
}

export function renderFlyerHtml(context: FlyerRenderContext): string {
  const pages = context.designPlan.pages;

  if (!pages.length) {
    throw new AppError("No flyer pages available for rendering.", 422);
  }

  const pageHtml = pages
    .map(
      (page) => `
        <section
          class="flyer-page"
          data-page-number="${page.pageNumber}"
          style="
            width:${mm(page.widthMm)};
            height:${mm(page.heightMm)};
          "
        >
          ${backgroundHtml(page.background, context)}

          ${page.blocks
            .map((block) => renderBlock(block, page.pageNumber, context))
            .join("")}
        </section>
      `,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />

  <meta
    http-equiv="Content-Security-Policy"
    content="default-src 'none'; img-src data:; style-src 'unsafe-inline';"
  />

  <title>Flyer Draft</title>

  <style>
    @page {
      size: ${mm(pages[0].widthMm)}
            ${mm(pages[0].heightMm)};
      margin: 0;
    }

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: white;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .flyer-page {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      break-after: page;
    }

    .flyer-page:last-child {
      break-after: auto;
    }

    .flyer-block {
      position: absolute;
      isolation: isolate;
      transform-origin: center;
      overflow: hidden;
    }

    .background-layer {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      z-index: -1;
    }

    .block-content {
      position: relative;
      width: 100%;
      height: 100%;
    }

    .text-container {
      display: flex;
      flex-direction: column;
      width: 100%;
      min-height: 100%;
    }
  </style>
</head>

<body>
  ${pageHtml}
</body>
</html>`;
}
