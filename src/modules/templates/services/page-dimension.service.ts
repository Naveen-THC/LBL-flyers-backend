import { AppError } from "../../../shared/errors";

import type {
  DesignPageSettings,
  DesignBlockPosition,
} from "../schemas/flyer-design-plan.schema";

import type {
  DesignMargins,
} from "../schemas/design-system.schema";


// ======================================================
// 1. TYPES
// ======================================================

export type PageFormat =
  DesignPageSettings["pageFormat"];

export type PageOrientation =
  DesignPageSettings["orientation"];

export interface PageDimensions {
  widthMm: number;
  heightMm: number;
}

export interface PageContentArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PagePixelDimensions {
  widthPx: number;
  heightPx: number;
  dpi: number;
}

interface PageSizeInches {
  width: number;
  height: number;
}


// ======================================================
// 2. SUPPORTED PAGE FORMATS
// Preserve existing project dimensions.
// ======================================================

const PAGE_FORMATS: Record<PageFormat, PageSizeInches> = {
  large_format: {
    width: 11,
    height: 17,
  },

  presentation_folder: {
    width: 9,
    height: 12,
  },

  a4: {
    width: 8.3,
    height: 11.7,
  },

  us_letter: {
    width: 8.5,
    height: 11,
  },

  a5: {
    width: 5.8,
    height: 8.3,
  },

  half_page: {
    width: 8.5,
    height: 5.5,
  },

  quarter_page: {
    width: 4.25,
    height: 5.5,
  },

  postcard: {
    width: 4,
    height: 6,
  },

  dl: {
    width: 3.9,
    height: 8.3,
  },

  rackcard: {
    width: 3.5,
    height: 8.5,
  },
};


// ======================================================
// 3. COMMON VALIDATION
// ======================================================

function ensureValidDimensions(
  dimensions: PageDimensions,
): void {
  if (
    !Number.isFinite(dimensions.widthMm) ||
    !Number.isFinite(dimensions.heightMm) ||
    dimensions.widthMm <= 0 ||
    dimensions.heightMm <= 0
  ) {
    throw new AppError(
      "Invalid page dimensions.",
      400,
    );
  }
}

function roundMm(value: number): number {
  return Math.round(value * 1000) / 1000;
}


// ======================================================
// 4. UNIT CONVERSION
// ======================================================

export function inchesToMm(
  inches: number,
): number {
  if (!Number.isFinite(inches) || inches < 0) {
    throw new AppError(
      "Invalid inch measurement.",
      400,
    );
  }

  return roundMm(inches * 25.4);
}

export function mmToInches(
  millimeters: number,
): number {
  if (
    !Number.isFinite(millimeters) ||
    millimeters < 0
  ) {
    throw new AppError(
      "Invalid millimeter measurement.",
      400,
    );
  }

  return millimeters / 25.4;
}

export function mmToPixels(
  millimeters: number,
  dpi = 300,
): number {
  if (
    !Number.isFinite(dpi) ||
    dpi <= 0 ||
    dpi > 1200
  ) {
    throw new AppError(
      "DPI must be greater than 0 and at most 1200.",
      400,
    );
  }

  return Math.round(
    mmToInches(millimeters) * dpi,
  );
}


// ======================================================
// 5. GET PHYSICAL PAGE DIMENSIONS
// ======================================================

export function getPageDimensions(
  pageFormat: PageFormat,
  orientation: PageOrientation,
): PageDimensions {
  if (
    !Object.prototype.hasOwnProperty.call(
      PAGE_FORMATS,
      pageFormat,
    )
  ) {
    throw new AppError(
      "Unsupported page format.",
      400,
    );
  }

  if (
    orientation !== "portrait" &&
    orientation !== "landscape"
  ) {
    throw new AppError(
      "Unsupported page orientation.",
      400,
    );
  }

  const format = PAGE_FORMATS[pageFormat];

  const shortSide = Math.min(
    format.width,
    format.height,
  );

  const longSide = Math.max(
    format.width,
    format.height,
  );

  const dimensions =
    orientation === "portrait"
      ? {
          widthMm: inchesToMm(shortSide),
          heightMm: inchesToMm(longSide),
        }
      : {
          widthMm: inchesToMm(longSide),
          heightMm: inchesToMm(shortSide),
        };

  ensureValidDimensions(dimensions);

  return dimensions;
}


// ======================================================
// 6. GET DIMENSIONS FROM FLYER SETTINGS
// ======================================================

export function getFlyerPageDimensions(
  pageSettings: DesignPageSettings,
): PageDimensions {
  const {
    pageFormat,
    orientation,
    pageCount,
  } = pageSettings;

  if (
    !Number.isInteger(pageCount) ||
    pageCount < 2 ||
    pageCount > 20 ||
    pageCount % 2 !== 0
  ) {
    throw new AppError(
      "Flyer page count must be an even number between 2 and 20.",
      400,
    );
  }

  return getPageDimensions(
    pageFormat,
    orientation,
  );
}


// ======================================================
// 7. CALCULATE AVAILABLE CONTENT AREA
// ======================================================

export function getPageContentArea(
  dimensions: PageDimensions,
  margins: DesignMargins,
): PageContentArea {
  ensureValidDimensions(dimensions);

  const marginValues = [
    margins.top,
    margins.right,
    margins.bottom,
    margins.left,
  ];

  if (
    marginValues.some(
      (value) =>
        !Number.isFinite(value) ||
        value < 0 ||
        value > 50,
    )
  ) {
    throw new AppError(
      "Page margins must be between 0 and 50 mm.",
      400,
    );
  }

  const width =
    dimensions.widthMm -
    margins.left -
    margins.right;

  const height =
    dimensions.heightMm -
    margins.top -
    margins.bottom;

  if (width <= 0 || height <= 0) {
    throw new AppError(
      "Page margins exceed the available page space.",
      400,
    );
  }

  return {
    x: roundMm(margins.left),
    y: roundMm(margins.top),
    width: roundMm(width),
    height: roundMm(height),
  };
}


// ======================================================
// 8. GET PAGE PIXEL DIMENSIONS
// ======================================================

export function getPagePixelDimensions(
  dimensions: PageDimensions,
  dpi = 300,
): PagePixelDimensions {
  ensureValidDimensions(dimensions);

  return {
    widthPx: mmToPixels(
      dimensions.widthMm,
      dpi,
    ),

    heightPx: mmToPixels(
      dimensions.heightMm,
      dpi,
    ),

    dpi,
  };
}


// ======================================================
// 9. CHECK ELEMENT BOUNDARIES
// ======================================================

export function isBlockWithinPage(
  position: DesignBlockPosition,
  dimensions: PageDimensions,
): boolean {
  ensureValidDimensions(dimensions);

  const {
    x,
    y,
    width,
    height,
  } = position;

  const values = [
    x,
    y,
    width,
    height,
  ];

  if (
    values.some(
      (value) => !Number.isFinite(value),
    ) ||
    x < 0 ||
    y < 0 ||
    width <= 0 ||
    height <= 0
  ) {
    return false;
  }

  const tolerance = 0.001;

  return (
    x + width <=
      dimensions.widthMm + tolerance &&
    y + height <=
      dimensions.heightMm + tolerance
  );
}


// ======================================================
// 10. CHECK ELEMENT WITHIN CONTENT AREA
// ======================================================

export function isBlockWithinContentArea(
  position: DesignBlockPosition,
  contentArea: PageContentArea,
): boolean {
  const values = [
    position.x,
    position.y,
    position.width,
    position.height,
    contentArea.x,
    contentArea.y,
    contentArea.width,
    contentArea.height,
  ];

  if (
    values.some(
      (value) => !Number.isFinite(value),
    ) ||
    position.width <= 0 ||
    position.height <= 0 ||
    contentArea.width <= 0 ||
    contentArea.height <= 0 ||
    position.x < 0 ||
    position.y < 0 ||
    contentArea.x < 0 ||
    contentArea.y < 0
  ) {
    return false;
  }

  const tolerance = 0.001;

  return (
    position.x >= contentArea.x - tolerance &&

    position.y >= contentArea.y - tolerance &&

    position.x + position.width <=
      contentArea.x +
        contentArea.width +
        tolerance &&

    position.y + position.height <=
      contentArea.y +
        contentArea.height +
        tolerance
  );
}