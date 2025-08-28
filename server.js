import express from "express";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
import dotenv from "dotenv";
import cors from "cors";

dotenv.config();

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(cors({
  origin: ["http://localhost:5000", "https://campuss.netlify.app"]
}));
app.use(express.json());

// Cloudinary config
cloudinary.config({
  cloud_name: process.env.CLOUD_NAME,
  api_key: process.env.CLOUD_API_KEY,
  api_secret: process.env.CLOUD_API_SECRET,
  secure: true,
});

// Upload multiple files
app.post("/upload", upload.array("files"), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, error: "No files uploaded" });
    }

    const uploadedFiles = [];

    for (let file of req.files) {
      try {
        const filePath = file.path;
        const fileNameParts = file.originalname.split(".");
        const fileExt = fileNameParts.length > 1 ? fileNameParts.pop().toLowerCase() : "";
        const baseName = fileNameParts.join(".");

        // Detect resource type
        const resourceType = ["pdf", "doc", "docx", "zip"].includes(fileExt)
          ? "raw"
          : "auto";

        // Conditional format: force PDF extension only for PDFs
        const uploadOptions = {
          folder: "my_notes",
          resource_type: resourceType,
          public_id: baseName,
          access_mode: "public",
        };
        if (fileExt === "pdf") {
          uploadOptions.format = "pdf"; // Force PDF format
        }

        const result = await cloudinary.uploader.upload(filePath, uploadOptions);

        // Normal Cloudinary URL
        const defaultUrl = result.secure_url;

        // Browser-friendly "force open" URL for PDFs
        const pdfUrl = fileExt === "pdf"
          ? cloudinary.url(result.public_id + ".pdf", { resource_type: "raw", type: "upload" })
          : defaultUrl;

        console.log("✅ Uploaded File:", file.originalname);
        console.log("🌍 Default Cloudinary URL:", defaultUrl);
        console.log("📄 Browser-Friendly PDF URL:", pdfUrl);

        // Clean up temp file
        fs.unlink(filePath, (err) => {
          if (err) console.error(`Error deleting temp file ${filePath}:`, err);
        });

        uploadedFiles.push({
          url: defaultUrl,
          pdf_url: pdfUrl,
          public_id: result.public_id,
          resource_type: result.resource_type,
          format: fileExt || null,
          created_at: result.created_at,
        });
      } catch (fileErr) {
        console.error(`❌ Error processing file ${file.originalname}:`, fileErr);
      }
    }

    if (uploadedFiles.length === 0) {
      return res.status(500).json({
        success: false,
        error: "Failed to upload any files",
      });
    }

    res.json({ success: true, files: uploadedFiles });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// List all files
app.get("/files", async (req, res) => {
  try {
    const [rawResult, imageResult, videoResult] = await Promise.all([
      cloudinary.api.resources({
        type: "upload",
        prefix: "my_notes/",
        max_results: 50,
        resource_type: "raw",
      }),
      cloudinary.api.resources({
        type: "upload",
        prefix: "my_notes/",
        max_results: 50,
        resource_type: "image",
      }),
      cloudinary.api.resources({
        type: "upload",
        prefix: "my_notes/",
        max_results: 50,
        resource_type: "video",
      }),
    ]);

    const files = [...rawResult.resources, ...imageResult.resources, ...videoResult.resources].map((f) => {
      const defaultUrl = f.secure_url;

      // Browser-friendly PDF URL
      const pdfUrl = f.format === "pdf"
        ? cloudinary.url(f.public_id + ".pdf", { resource_type: "raw", type: "upload" })
        : defaultUrl;

      console.log("🌍 Default URL:", defaultUrl);
      console.log("📄 Browser-Friendly PDF URL:", pdfUrl);

      return {
        url: defaultUrl,
        pdf_url: pdfUrl,
        public_id: f.public_id,
        resource_type: f.resource_type,
        format: f.format,
        created_at: f.created_at,
      };
    });

    res.json({ success: true, files });
  } catch (err) {
    console.error("List files error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Error middleware
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, error: "Internal server error" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
