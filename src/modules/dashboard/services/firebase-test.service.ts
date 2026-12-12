
import { db } from "../../../config/firebase";

export const testFirebaseConnection = async () => {
  const testCollection = db.collection("_connection_tests");

  // Save a test document
  const document = await testCollection.add({
    message: "LBL Pharmacy Firebase connection successful",
    createdAt: new Date().toISOString(),
  });

  // Read the saved document
  const savedDocument = await testCollection.doc(document.id).get();

  return {
    connected: savedDocument.exists,
    documentId: document.id,
    message: "Firebase Firestore connection successful",
  };
};
