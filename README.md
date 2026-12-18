<div align="center">

# LBL Pharmacy Flyers Backend

### AI-Powered Pharmaceutical Content & Creative Design Platform

Developed for **TheHealthConvo.AI**

![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-Framework-000000?logo=express)
![TypeScript](https://img.shields.io/badge/TypeScript-Language-3178C6?logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Database-FFCA28?logo=firebase)
![OpenAI](https://img.shields.io/badge/OpenAI-Artificial_Intelligence-412991?logo=openai)
![Status](https://img.shields.io/badge/Status-In_Development-orange)

</div>

---

## 📖 Project Overview

The LBL Pharmacy Flyers Backend is an AI-powered platform designed to automate the creation of pharmaceutical Leave Behind Literature (LBL).

The system processes pharmaceutical reference documents, extracts evidence-based information, generates structured content, manages visual assets and creates custom flyer designs.

The platform emphasizes source traceability, medical content preservation, secure data management and mandatory human review.

---

## ✨ Key Features

### Project Management

- Pharmaceutical product project creation
- Product information management
- Configurable page count, format and orientation
- Reference document management

### Document Intelligence

- PDF and DOCX document processing
- Digital text extraction
- OCR-based scanned document processing
- AI-powered pharmaceutical document analysis
- Source evidence tracking
- Missing information detection
- Conflicting information detection

### AI Content Generation

- Evidence-based pharmaceutical content generation
- Page-aware content organization
- Structured AI response validation
- AI input token optimization
- AI usage tracking
- Content draft management

### Creative Design

- Independent AI creative direction
- Dynamic page layout planning
- Custom colour palettes and typography
- Image positioning and page assignment
- Background and decorative element support
- Flexible design schema
- Design validation and version management

### Rendering and Export

- HTML flyer preview
- Page-wise image preview
- Rendering validation
- PDF export
- PNG export
- JPEG export
- Saved export management

---

## 🛠️ Technology Stack

| Technology | Responsibility |
|---|---|
| Node.js | Server runtime |
| Express.js | REST API development |
| TypeScript | Type-safe backend development |
| Firebase Firestore | Database |
| Firebase Storage | Document and asset storage |
| OpenAI API | AI analysis, content and creative planning |
| Zod | Data and AI response validation |
| PDF.js | PDF document extraction |
| Mammoth | DOCX document extraction |
| Tesseract.js | Optical character recognition |
| Sharp | Image processing |
| Multer | File uploads |
| Playwright | Flyer preview and document rendering |
| Postman | REST API testing |

---

## 🏗️ System Workflow

```mermaid
flowchart TD
    A[Create Pharmaceutical Project] --> B[Upload Reference Documents]
    B --> C[Text Extraction and OCR]
    C --> D[AI Document Analysis]
    D --> E[Structured Content Generation]
    E --> F[Image Upload and Page Assignment]
    F --> G[AI Creative Design Planning]
    G --> H[Design Validation]
    H --> I[HTML and Image Rendering]
    I --> J[Flyer Preview]
    J --> K[Export]
    K --> L[Human Medical Review]
```

---

## 📂 Project Structure

```text
LBL-flyers-backend/
│
├── src/
│   ├── config/
│   ├── integrations/
│   ├── middleware/
│   ├── modules/
│   │   ├── dashboard/
│   │   ├── lbl/
│   │   ├── ai-content/
│   │   ├── ai-usage/
│   │   ├── content-analysis/
│   │   ├── flyer-assets/
│   │   ├── templates/
│   │   └── document-generation/
│   ├── routes/
│   ├── shared/
│   ├── app.ts
│   └── server.ts
│
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

The backend follows a modular architecture with independent controllers,
services, repositories, providers, schemas and middleware.

---

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- Git
- Firebase project
- OpenAI API access
- Postman for API testing

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a local `.env` file using the provided `.env.example`.

```powershell
Copy-Item .env.example .env
```

Only run this command if a local `.env` file does not already exist.

Update Firebase configuration, authentication credentials and
OpenAI settings with your own values.

### Environment Configuration

The following is a partial configuration example:

```env
NODE_ENV=development
PORT=5000

CORS_ORIGINS=http://localhost:5173

AI_ENABLED=false

OPENAI_API_KEY=
OPENAI_MODEL=
OPENAI_DESIGN_MODEL=
```

See `.env.example` for the complete list of environment variables,
including the Firebase configuration required by this project.

Set `AI_ENABLED=true` after configuring valid OpenAI credentials
and supported models.

Never commit real API keys or Firebase service account credentials.

### 3. Install Rendering Browser

```bash
npx playwright install chromium
```

### 4. Start Development Server

```bash
npm run dev
```

The backend should be available at:

```text
http://localhost:5000
```

### 5. Build Project

```bash
npm run build
```

---

## 🔌 API Documentation

### Health Check

```http
GET /api/health
```

### API Base URL

```text
http://localhost:5000/api/v1
```

### API Modules

| Module | Endpoint |
|---|---|
| LBL Projects | `/api/v1/lbl-projects` |
| AI Content | `/api/v1/ai-content` |
| Content Analysis | `/api/v1/content-analysis` |
| Flyer Assets | `/api/v1/ai-content` |
| Creative Design | `/api/v1/templates` |
| Document Generation | `/api/v1/document-generation` |

### Generate AI Content

```http
POST /api/v1/ai-content/projects/:projectId/generate
```

### Upload Flyer Images

```http
POST /api/v1/ai-content/projects/:projectId/drafts/:draftId/assets
```

### Assign Image to Page

```http
PATCH /api/v1/ai-content/projects/:projectId/drafts/:draftId/assets/:assetId/page
```

Request body:

```json
{
  "pageNumber": 1
}
```

### Generate Creative Design

```http
POST /api/v1/templates/projects/:projectId/drafts/:draftId/designs/generate
```

### Validate Flyer Rendering

```http
GET /api/v1/document-generation/projects/:projectId/drafts/:draftId/designs/:designId/validate
```

### Preview Generated Flyer

```http
GET /api/v1/document-generation/projects/:projectId/drafts/:draftId/designs/:designId/preview/html
```

---

## 🧪 Testing

Run document analysis schema tests:

```bash
npx tsx src/modules/ai-content/tests/analysis/document-analysis.test.ts
```

Run document analysis service tests:

```bash
npx tsx src/modules/ai-content/tests/analysis/document-analysis.service.test.ts
```

Run flyer content generation tests:

```bash
npx tsx src/modules/ai-content/tests/generation/flyer-content.service.test.ts
```

Live API integration testing is performed using Postman,
PowerShell and Firebase Console.

---

## 📊 Development Progress

**Last updated: 18 December 2026**

| Module | Status |
|---|---|
| Backend Configuration | ✅ Completed |
| Firebase Integration | ✅ Completed |
| Project Management | ✅ Tested |
| Document Upload | ✅ Tested |
| PDF and DOCX Extraction | ✅ Tested |
| OCR Processing | ✅ Tested |
| AI Document Analysis | ✅ Tested |
| AI Token Optimization | ✅ Implemented |
| AI Content Generation | ✅ Tested |
| AI Usage Tracking | ✅ Tested |
| Flyer Asset Management | ✅ Tested |
| Image Page Assignment | ✅ Tested |
| AI Creative Design | 🟡 Functional; quality improvement pending |
| Rendering Validation | ✅ Tested |
| Flyer Preview | ✅ Tested |
---

## 🗺️ Future Development Roadmap

### Creative Design Engine V2

- [ ] Multimodal AI image understanding
- [ ] Independent visual concept development
- [ ] Advanced background design
- [ ] Intelligent image positioning
- [ ] Custom shapes, curves and masks
- [ ] Content-aware typography and spacing
- [ ] Rendered screenshot quality assessment
- [ ] Automated layout correction
- [ ] Creative design token optimization

### Production Readiness

- [ ] Complete live export testing
- [ ] Complete frontend integration
- [ ] Investigate dependency deprecation warnings
- [ ] Investigate event listener warnings
- [ ] Security and performance testing
- [ ] Production deployment

---

## 🔐 Security and Medical Review

- Environment variables and credentials must remain private.
- Uploaded pharmaceutical documents are treated as untrusted source data.
- AI-generated information must remain supported by supplied sources.
- Medical warnings and safety information must be preserved.
- Generated flyers remain drafts until reviewed by qualified professionals.

AI-generated content does not constitute independent
clinical or regulatory approval.

---

## 🏢 Project Information

| Information | Details |
|---|---|
| Project | LBL Pharmacy Flyers |
| Organization | TheHealthConvo.AI |
| Architecture | Modular TypeScript REST API |
| Database | Firebase Firestore |
| Development Status | Active Development |

---

<div align="center">

**LBL Pharmacy Flyers Platform**

Developed for TheHealthConvo.AI

</div>