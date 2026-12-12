
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";

import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

// Firebase Storage bucket name
const storageBucket = "lbl-flyers-backend.firebasestorage.app";

// Locate Firebase service account credentials
const serviceAccountPath = path.join(
  process.cwd(),
  "secrets",
  "serviceAccountKey.json"
);

// Read Firebase service account credentials
const serviceAccount = JSON.parse(
  readFileSync(serviceAccountPath, "utf-8")
) as ServiceAccount;

// Initialize Firebase Admin SDK
const firebaseApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({
        credential: cert(serviceAccount),
        storageBucket,
      });

// Initialize Firestore
const db = getFirestore(firebaseApp);

// Initialize Firebase Storage
const storage = getStorage(firebaseApp).bucket(storageBucket);

// Export Firebase instances
export { firebaseApp, db, storage };
