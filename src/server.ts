
import app from "./app";
import { env } from "./config";

const startServer = (): void => {
  const server = app.listen(env.PORT, () => {
    console.log("------------------------------------");
    console.log("LBL Pharmacy Backend");
    console.log(`Environment: ${env.NODE_ENV}`);
    console.log(`Server running on port ${env.PORT}`);
    console.log(
      `Health: http://localhost:${env.PORT}/api/health`
    );
    console.log("------------------------------------");
  });

  server.on("error", (error) => {
    console.error("Server startup error:", error);
    process.exit(1);
  });
};

startServer();
