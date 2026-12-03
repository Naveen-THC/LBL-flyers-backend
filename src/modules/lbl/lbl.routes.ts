
import { Router } from "express";
import multer from "multer";

import { AppError } from "../../shared/errors";
import { validateBody } from "../../middleware";
import { parseLblFormData } from "../../middleware/parse-lbl-form-data.middleware";

import {
  createLblController,
  getAllLblController,
  getLblController,
  updateLblController,
  deleteLblController,
} from "./controllers";

import {
  uploadLblDocumentsController,
  getLblDocumentsController,
  downloadLblDocumentController,
  deleteLblDocumentController,
} from "./controllers/lbl-document.controller";

import {
  createLblSchema,
  updateLblSchema,
} from "./schemas";

const router = Router();

const uploadDocuments = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 5,
  },
  fileFilter: (_req, file, callback) => {
    const allowedTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(
        new AppError("Only PDF and DOCX files are allowed", 400)
      );
    }

    callback(null, true);
  },
});

// Create project and upload its reference documents in one request.
router.post(
  "/",
  uploadDocuments.array("files", 5),
  parseLblFormData,
  validateBody(createLblSchema),
  createLblController
);

// Project CRUD.
router.get("/", getAllLblController);
router.get("/:projectId", getLblController);

router.patch(
  "/:projectId",
  validateBody(updateLblSchema),
  updateLblController
);

router.delete("/:projectId", deleteLblController);

// Reference document management.
router.post(
  "/:projectId/documents",
  uploadDocuments.array("files", 5),
  uploadLblDocumentsController
);

router.get("/:projectId/documents", getLblDocumentsController);

router.get(
  "/:projectId/documents/:documentId/download",
  downloadLblDocumentController
);

router.delete(
  "/:projectId/documents/:documentId",
  deleteLblDocumentController
);

export default router;
