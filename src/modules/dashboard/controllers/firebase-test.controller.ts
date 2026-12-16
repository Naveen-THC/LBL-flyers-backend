
import type { Request, Response } from "express";
import { testFirebaseConnection } from "../services/firebase-test.service";

export const checkFirebaseConnection = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const result = await testFirebaseConnection();

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Firebase connection failed:", error);

    res.status(500).json({
      success: false,
      message: "Firebase connection failed",
    });
  }
};
