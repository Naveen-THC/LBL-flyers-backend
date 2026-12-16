
import { db } from "../../../config/firebase";
import { AppError } from "../../../shared/errors";
import type { FlyerContent } from "../schemas/flyer-content.schema";

export interface GeneratedFlyerDraftVersion {
  id: string;
  projectId: string;
  draftId: string;
  versionNumber: number;
  flyerContent: FlyerContent;
  status: "draft";
  reviewRequired: true;
  createdAt: string;
}

const getDraftRef = (projectId: string, draftId: string) =>
  db
    .collection("lbl_projects")
    .doc(projectId)
    .collection("generated_flyer_drafts")
    .doc(draftId);

const getVersionsCollection = (
  projectId: string,
  draftId: string,
) => getDraftRef(projectId, draftId).collection("versions");

export async function createGeneratedFlyerDraftVersion(
  projectId: string,
  draftId: string,
  flyerContent: FlyerContent,
): Promise<GeneratedFlyerDraftVersion> {
  const draftRef = getDraftRef(projectId, draftId);
  const collection = getVersionsCollection(projectId, draftId);

  return db.runTransaction(async (transaction) => {
    const draftSnapshot = await transaction.get(draftRef);

    if (!draftSnapshot.exists) {
      throw new AppError(
        "Generated flyer draft not found.",
        404,
      );
    }

    const latestSnapshot = await transaction.get(
      collection.orderBy("versionNumber", "desc").limit(1),
    );

    const latestVersion = latestSnapshot.empty
      ? 0
      : Number(
          latestSnapshot.docs[0].data().versionNumber ?? 0,
        );

    const versionRef = collection.doc();

    const version: GeneratedFlyerDraftVersion = {
      id: versionRef.id,
      projectId,
      draftId,
      versionNumber: latestVersion + 1,
      flyerContent,
      status: "draft",
      reviewRequired: true,
      createdAt: new Date().toISOString(),
    };

    const serializedSize = Buffer.byteLength(
      JSON.stringify(version),
      "utf8",
    );

    if (serializedSize > 900 * 1024) {
      throw new AppError(
        "Draft version is too large to save.",
        413,
      );
    }

    transaction.create(versionRef, version);

    return version;
  });
}

export async function getGeneratedFlyerDraftVersions(
  projectId: string,
  draftId: string,
): Promise<GeneratedFlyerDraftVersion[]> {
  const draftSnapshot = await getDraftRef(
    projectId,
    draftId,
  ).get();

  if (!draftSnapshot.exists) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }

  const snapshot = await getVersionsCollection(
    projectId,
    draftId,
  )
    .orderBy("versionNumber", "desc")
    .get();

  return snapshot.docs.map((document) => ({
    ...document.data(),
    id: document.id,
  })) as GeneratedFlyerDraftVersion[];
}

export async function getGeneratedFlyerDraftVersion(
  projectId: string,
  draftId: string,
  versionId: string,
): Promise<GeneratedFlyerDraftVersion> {
  const draftSnapshot = await getDraftRef(
    projectId,
    draftId,
  ).get();

  if (!draftSnapshot.exists) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }

  const snapshot = await getVersionsCollection(
    projectId,
    draftId,
  )
    .doc(versionId)
    .get();

  if (!snapshot.exists) {
    throw new AppError("Draft version not found.", 404);
  }

  return {
    ...snapshot.data(),
    id: snapshot.id,
  } as GeneratedFlyerDraftVersion;
}
