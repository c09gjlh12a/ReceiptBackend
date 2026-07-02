const express = require("express");
const multer = require("multer");
const dotenv = require("dotenv");
const { GoogleGenAI } = require("@google/genai");

dotenv.config();

const app = express();
const upload = multer({
  limits: {
    fileSize: 8 * 1024 * 1024 // 8MB
  }
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function callGeminiWithRetry(payload, maxRetries = 5) {
  let lastError;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await ai.models.generateContent(payload);
    } catch (err) {
      lastError = err;

      const status = err.status;
      if (![429, 500, 503].includes(status)) {
        throw err;
      }

      const wait = 1000 * Math.pow(2, i);
      console.log(`Gemini busy, retry ${i + 1}/${maxRetries} after ${wait}ms`);
      await sleep(wait);
    }
  }

  throw lastError;
}
app.get("/", (req, res) => {
  res.send("Receipt backend is running");
});

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function callGeminiWithRetry(payload, maxRetries = 5) {
  let lastError;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await ai.models.generateContent(payload);
    } catch (err) {
      lastError = err;

      const status = err.status;
      if (![429, 500, 503].includes(status)) {
        throw err;
      }

      const wait = 1000 * Math.pow(2, i);
      console.log(`Gemini busy, retry ${i + 1}/${maxRetries} after ${wait}ms`);
      await sleep(wait);
    }
  }

  throw lastError;
}
app.post("/parse-receipt", upload.single("image"), async (req, res) => {
  try {
    console.log("=== /parse-receipt called ===");

    if (!req.file) {
      return res.status(400).json({ error: "No image uploaded" });
    }

    console.log("mime:", req.file.mimetype);
    console.log("size:", req.file.size);

    const imageBase64 = req.file.buffer.toString("base64");

    const prompt = `
You are a Japanese receipt parser.

Extract ONLY purchased items and receipt summary from this image.
Notice that if the quantity is not 1, find the total price not unit price.
Do NOT include store name, address, phone, date, subtotal as item,
total as item, tax line as item, change, payment, notes, or registration number.
Return ONLY valid JSON. No markdown.

JSON format:
{
  "items": [
    {
      "name": "string",
      "price": 0,
      "quantity": 1,
      "TotalPrice": 0,
      "taxRate": 8,
      "taxIncluded": true,
      "confidence": 0.0
    }
  ],
  "summary": {
    "subtotal": 0,
    "tax": 0,
    "discount": 0,
    "total": 0
  }
}

Rules:
- price must be the final line price for that item.
- quantity should be null if unknown.
- TotalPrice should be null if unknown.
- taxRate should be 8, 10, or null.
- taxIncluded should be true, false, or null.
- discount should be negative if shown as a discount.
`;

    console.log("Sending to Gemini...");

    const result = await callGeminiWithRetry({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: req.file.mimetype || "image/jpeg",
                data: imageBase64
              }
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json"
      }
    });

    console.log("Gemini returned");

    const text = result.text;
    console.log(text);

    const json = JSON.parse(text);
    res.json(json);

  } catch (err) {
    console.error("Error:", err);

    res.status(500).json({
      error: "Gemini parsing failed",
      detail: String(err)
    });
  }
});
const http = require("http");

const server = http.createServer(app);

server.listen(3000, "0.0.0.0", () => {
  console.log("Running on http://localhost:3000");
});