# ecomerceNext Next — AI Management, Website Setup, Setup & Configurations, and Dynamic Homepage Implementation Guide

> **Target Project:** `D:\xampp82\htdocs\ecommerceNext`  
> **Reference Project:** `D:\xampp82\htdocs\ecomercenext`  
> **Architecture:** Laravel API v1 (`routes/api_v1.php`, `app/`) + Next.js App Router (`frontend/src/`)

---

## Table of Contents

1. [Overview](#1-overview)
2. [Module 1: Storefront AI Assistant & Admin AI Management Suite](#2-module-1-storefront-ai-assistant--admin-ai-management-suite)
3. [Module 2: Dynamic Website Setup Suite](#3-module-2-dynamic-website-setup-suite)
4. [Module 3: Setup & Configurations Suite](#4-module-3-setup--configurations-suite)
5. [Module 4: Multi-Template Dynamic Homepage Upgrade](#5-module-4-multi-template-dynamic-homepage-upgrade)
6. [Complete Route Reference](#6-complete-route-reference)
7. [Complete File Map for `ecommerceNext`](#7-complete-file-map-for-ecomercenextnext)
8. [Admin Sidebar Navigation Structure](#8-admin-sidebar-navigation-structure)
9. [Ready-to-Use AI Implementation Prompt](#9-ready-to-use-ai-implementation-prompt)
10. [Verification Checklist](#10-verification-checklist)

---

## 1. Overview

This document specifies four interconnected modules to bring `D:\xampp82\htdocs\ecommerceNext` up to full feature parity with `D:\xampp82\htdocs\ecomercenext` (and to serve as a reusable blueprint for any e-commerce project):

| Suite | Scope | Key Capabilities |
|---|---|---|
| **AI Assistant & AI Management** | Storefront + 13 Admin Modules | Floating AI drawer, full AI workspace, SSE streaming, tool calling, multi-provider gateway, prompt versioning, AI SQL report generator (PDF/Excel), cost/budget & safety controls. |
| **Website Setup** | Storefront + 10 Admin Modules | Live-selectable homepage & header templates, section visibility toggles, auth layout switcher, dynamic header/menu/footer builders, CMS pages, appearance & popup settings. |
| **Setup & Configurations** | 10 Admin Modules | Languages, Currency, VAT & Tax, SMTP (+ test email), Order Configuration, File System & Cache, Social Logins, Facebook, Google, and General Configuration. |
| **Dynamic Homepage** | Storefront `/` | Multi-template `HomepageRenderer` with live `?preview_homepage=<key>&embed=1` support, `bootstrap.website` section toggles, lazy reveal animations, and AI contextual triggers. |

---

## 2. Module 1: Storefront AI Assistant & Admin AI Management Suite

### 2.1 Storefront AI Assistant
- **Floating Drawer (`AiAssistantDrawer`)**: Mounted globally in `frontend/src/app/(storefront)/layout.tsx` so shoppers can open it from any page.
- **Dedicated Workspace (`/ai-assistant`)**: Full-screen chat interface with conversation sidebar, streaming markdown responses, product cards, garage/service cards, and safety disclaimers.
- **Contextual Triggers (`AiContextualTrigger`)**: Embedded buttons on the homepage, product pages, and comparison views that open the AI assistant with pre-filled context.
- **Capabilities**:
  - SSE token streaming (`POST /api/v1/ai/conversations/{uuid}/messages/stream`)
  - Image/part identification (`POST /api/v1/ai/identify-image`)
  - Compatibility explanation (`POST /api/v1/ai/compatibility/explain`)
  - Product comparison explanation (`POST /api/v1/ai/compare/explain`)
  - Garage/service recommendations (`GET /api/v1/ai/garages/recommend`)
  - Recommendation click tracking (`POST /api/v1/ai/recommendations/{id}/click`)

### 2.2 Admin AI Management (13 Sub-Modules)

| # | Sidebar Label | Admin Route | Purpose |
|---|---|---|---|
| 1 | **AI Dashboard** | `/admin/ai` | Master AI kill switch (`PATCH /admin/ai/master-toggle`), KPI cards (requests, tokens, cost, latency, error rate), active providers & models summary. |
| 2 | **AI Chat History** | `/admin/ai/conversations` & `/[uuid]` | Searchable customer conversation viewer, message transcript inspection, delete, and CSV export. |
| 3 | **AI Report Generator** | `/admin/ai/reports` & `/[uuid]` | Natural-language to read-only SQL report pipeline with schema sync, live step progress, cancel, follow-up questions, bookmarking, and PDF/Excel export. |
| 4 | **AI Report History** | `/admin/ai/reports/history` | List of previously generated reports with status filters, bookmarks, and quick re-open/export. |
| 5 | **Saved Report Templates** | `/admin/ai/reports/templates` | Reusable report prompts/templates with one-click execution (`POST /admin/ai/reports/templates/{id}/run`). |
| 6 | **Provider Settings** | `/admin/ai/providers` | Manage OpenAI, Anthropic, Gemini, DeepSeek, and Custom OpenAI-compatible providers with encrypted API keys, SSRF endpoint validation, **Test Connection**, and **Discover Models**. |
| 7 | **Model Management** | `/admin/ai/models` | Enable/disable models, configure context window, vision/streaming flags, and default model assignments. |
| 8 | **AI Feature Configuration** | `/admin/ai/features` | Per-feature enable/disable, primary & fallback model selection, temperature, max tokens, and rate/quota limits. |
| 9 | **Prompt Management** | `/admin/ai/prompts` | Versioned system prompt templates with draft creation, **Publish**, **Rollback**, and live **Test** sandbox. |
| 10 | **Usage & Analytics** | `/admin/ai/usage` | Token and request breakdown by feature, model, and user role over time. |
| 11 | **API Logs** | `/admin/ai/logs` | Auditable request/response logs (latency, HTTP/provider status, error codes, token counts, estimated cost). |
| 12 | **Cost Management** | `/admin/ai/costs` | Per-model input/output token pricing (`PUT /admin/ai/pricing/{modelId}`), daily/monthly spend caps, and budget alerts. |
| 13 | **Safety Configuration** | `/admin/ai/safety` | Prompt-injection guard settings, domain-scope rules, safety banners/disclaimers, and safety event logs. |

### 2.3 Database Tables & Models (`app/Models/AI/`)
Create two migrations:
- `*_create_ecomercenext_ai_system_tables.php`:
  - `ai_settings`, `ai_providers`, `ai_models`, `ai_model_pricing`, `ai_feature_settings`, `ai_prompt_templates`, `ai_prompt_versions`, `ai_conversations`, `ai_conversation_messages`, `ai_request_logs`, `ai_usage_records`, `ai_safety_events`, `ai_recommendation_records`
- `*_create_ai_report_tables.php`:
  - `ai_generated_reports`, `ai_report_generation_steps`, `ai_report_saved_templates`, `ai_report_schema_catalog`

### 2.4 Backend Service Layer (`app/Services/AI/`)
- **Core**: `AiGatewayService`, `AiAssistantOrchestrator`, `AiConfigService`, `AiQuotaService`, `AiDomainScopeService`, `PromptManagementService`, `PromptInjectionGuard`, `AutomotiveSafetyService`
- **Contracts & DTOs**: `Contracts/AiProviderInterface`, `DTOs/AiRequest`, `DTOs/AiResponse`, `DTOs/AiUsage`, `DTOs/AiProviderException`
- **Providers**: `AiProviderFactory`, `AbstractAiProvider`, `OpenAiProvider`, `AnthropicProvider`, `GeminiProvider`, `DeepSeekProvider`, `CustomOpenAiCompatibleProvider`
- **Security**: `AiCredentialService` (Laravel encryption, masked display), `EndpointSecurityValidator` (blocks private/loopback IPs for SSRF safety)
- **Tools**: `AiCatalogToolService`, `AiImageIdentificationService`, `AiCompatibilityToolService`, `AiComparisonToolService`, `AiGarageToolService`
- **Reports**: `ReportSchemaCatalogService`, `ReportRelationshipPathService`, `ReportIntentService`, `ReportQueryValidator` (SELECT-only, allowlisted tables, row & timeout caps), `ReportQueryExecutor`, `ReportFormatterService`, `ReportGenerationPipelineService`, `ReportExportService` + `app/Exports/AiReportExcelExport.php`

---

## 3. Module 2: Dynamic Website Setup Suite

All Website Setup settings are persisted in `business_settings` (JSON-encoded for structured groups) and exposed to the storefront via `BootstrapController@index` under `data.website`.

| # | Sidebar Label | Admin Route | API Endpoint (`/api/v1/admin/website/...`) | Purpose |
|---|---|---|---|---|
| 1 | **Select Homepage** | `/admin/website/select-homepage` | `GET/PUT /select-homepage` | Choose active homepage template (`ecomercenext_default`, `ecomercenext_motion`, `napa_pro`, `classic`, `metro`, `minima`, `megamart`, `reclassic`) with live embedded iframe preview. |
| 2 | **Select Header** | `/admin/website/select-header` | `GET/PUT /select-header` | Choose header layout style with `HeaderTemplatePreview`. |
| 3 | **ecomerceNext Homepage** | `/admin/ecomercenext/homepage` | Existing `/admin/ecomercenext/homepage*` | Manage homepage sections, ordering, top banners, testimonials, and partners. |
| 4 | **Homepage Settings** | `/admin/website/homepage-settings` | `GET/PUT /homepage-settings` | Toggle visibility of homepage blocks (`show_hero_slider`, `show_vehicle_finder`, `show_featured_categories`, `show_flash_deals`, `show_best_selling`, `show_top_brands`, `show_promo_banners`). |
| 5 | **Authentication Layout & Settings** | `/admin/website/auth-layout` | `GET/PUT /auth-layout` | Configure login/register visual layout and imagery with `AuthLayoutPreview`. |
| 6 | **Header Settings** | `/admin/website/header` | `GET/PUT /header` | Header logo, sticky behavior, announcement bar, language/currency switcher visibility, helpline. |
| 7 | **Header Menu** | `/admin/website/header-menu` | `GET/PUT /header-menu` | Manage dynamic navigation links (EN/AR labels, URLs, order, enable/disable). |
| 8 | **Footer** | `/admin/website/footer` | `GET/PUT /footer` | Footer logo, EN/AR about text, contact info, social links, link columns, copyright, payment badges. |
| 9 | **Pages** | `/admin/website/pages` | `GET/POST/PUT/DELETE /pages` | CRUD for custom CMS pages (title, slug, HTML/rich content, SEO meta) served at `/[slug]`. |
| 10 | **Appearance** | `/admin/website/appearance` | `GET/PUT /appearance` | Brand colors, favicon/logo, website popup modal (`show_website_popup`, title, content), custom CSS/scripts. |

---

## 4. Module 3: Setup & Configurations Suite

Consolidates system configuration into `/admin/languages` and a URL-synced tabbed workspace at `/admin/settings?tab=<tabId>`.

| # | Sidebar Label | Admin Route | Purpose |
|---|---|---|---|
| 1 | **Languages** | `/admin/languages` | Manage locales, language codes, RTL flags, enable/disable, edit, delete. |
| 2 | **Currency** | `/admin/settings?tab=currency` | Manage currencies, exchange rates, default currency, symbol format, decimal places. |
| 3 | **Vat & TAX** | `/admin/settings?tab=tax` | Manage VAT/tax rules, default tax rate, tax-inclusive/exclusive pricing. |
| 4 | **SMTP Settings** | `/admin/settings?tab=smtp` | Configure mail driver, host, port, encryption, credentials, from name/address, and **Send Test Email** (`POST /admin/settings/test-smtp`). |
| 5 | **Order Configuration** | `/admin/settings?tab=order-configuration` | Minimum order amount, guest checkout, auto-cancel unpaid window, invoice prefix, COD rules. |
| 6 | **File System & Cache Configuration** | `/admin/settings?tab=file-system` | Local vs S3/R2 storage configuration, cache driver status, one-click **Clear Cache** (`POST /admin/system/clear-cache`). |
| 7 | **Social media Logins** | `/admin/settings?tab=social-logins` | Enable/disable OAuth providers (Google, Facebook, Apple/X) with client ID/secret and copyable callback URLs. |
| 8 | **Facebook** | `/admin/settings?tab=facebook` | Facebook Pixel ID, Conversions API token, Messenger Chat widget settings. |
| 9 | **Google** | `/admin/settings?tab=google` | Google Analytics 4, Google Tag Manager, Google reCAPTCHA v2/v3, Google Maps API key. |
| 10 | **General Configuration** | `/admin/settings?tab=general` | Site name, motto, contact info, timezone, maintenance mode, email verification, and server/system info. |

---

## 5. Module 4: Multi-Template Dynamic Homepage Upgrade

1. **Server Component (`frontend/src/app/(storefront)/page.tsx`)**:
   - Accept `searchParams?: Promise<{ preview_homepage?: string; embed?: string }>`.
   - Pass `initialHomepageSelect={bootstrap?.website?.homepage_select || "ecomercenext_default"}`, `previewHomepage`, and `isEmbeddedPreview` to `HomepageRenderer`.
2. **Renderer (`frontend/src/components/storefront/HomepageRenderer.tsx`)**:
   - Resolve `activeTemplate` from `previewHomepage` (if valid) or `bootstrap?.website?.homepage_select`.
   - Filter `sections` using `bootstrap?.website?.homepage_settings` boolean toggles.
   - Delegate rendering to:
     - `NapaProHomepage` (`napa_pro`)
     - `EcomerceNextMotionHomepage` (`ecomercenext_motion`)
     - `DynamicHomepageTemplate` (`classic`, `metro`, `minima`, `megamart`, `reclassic`)
     - Default ecomerceNext layout (`ecomercenext_default`)
   - Wrap sections with `LazyRevealSection` and include `AiContextualTrigger` entry points.

---

## 6. Complete Route Reference

### 6.1 Backend API Routes (`routes/api_v1.php`)

#### Storefront AI (`/api/v1/ai`)
- `GET /ai/status`
- `GET /ai/conversations`
- `POST /ai/conversations`
- `GET /ai/conversations/{uuid}`
- `DELETE /ai/conversations/{uuid}`
- `POST /ai/conversations/{uuid}/messages`
- `POST /ai/conversations/{uuid}/messages/stream`
- `POST /ai/identify-image`
- `POST /ai/compatibility/explain`
- `POST /ai/compare/explain`
- `GET /ai/garages/recommend`
- `POST /ai/recommendations/{id}/click`

#### Admin AI Management (`/api/v1/admin/ai`)
- `GET /admin/ai/dashboard`
- `PATCH /admin/ai/master-toggle`
- `GET /admin/ai/settings` | `PUT /admin/ai/settings`
- `GET /admin/ai/logs`
- `GET /admin/ai/safety`
- `GET/POST /admin/ai/providers` | `PUT/DELETE /admin/ai/providers/{id}`
- `POST /admin/ai/providers/{id}/test` | `POST /admin/ai/providers/{id}/discover-models`
- `GET/POST /admin/ai/models` | `PUT/DELETE /admin/ai/models/{id}`
- `GET /admin/ai/features` | `PUT /admin/ai/features/{featureKey}`
- `GET /admin/ai/pricing` | `PUT /admin/ai/pricing/{modelId}`
- `GET /admin/ai/prompts` | `POST /admin/ai/prompts/{templateId}/versions`
- `POST /admin/ai/prompts/{templateId}/versions/{versionId}/{publish|rollback|test}`
- `GET /admin/ai/reports` | `POST /admin/ai/reports/generate`
- `GET /admin/ai/reports/schema` | `POST /admin/ai/reports/schema/sync`
- `GET/POST /admin/ai/reports/templates` | `POST /admin/ai/reports/templates/{id}/run` | `DELETE /admin/ai/reports/templates/{id}`
- `GET /admin/ai/reports/{uuid}/progress` | `POST /admin/ai/reports/{uuid}/{cancel|follow-up}` | `PATCH /admin/ai/reports/{uuid}/bookmark`
- `GET /admin/ai/reports/{uuid}/export/{pdf|excel}` | `GET/DELETE /admin/ai/reports/{uuid}`
- `GET /admin/ai/conversations` | `GET /admin/ai/conversations/export` | `GET/DELETE /admin/ai/conversations/{uuid}`

#### Admin Website Setup (`/api/v1/admin/website`)
- `GET/PUT /admin/website/select-homepage`
- `GET/PUT /admin/website/select-header`
- `GET/PUT /admin/website/homepage-settings`
- `GET/PUT /admin/website/auth-layout`
- `GET/PUT /admin/website/header`
- `GET/PUT /admin/website/header-menu`
- `GET/PUT /admin/website/footer`
- `GET/PUT /admin/website/appearance`
- `GET/POST /admin/website/pages` | `PUT/DELETE /admin/website/pages/{id}`

#### Admin Setup & Configurations (`/api/v1/admin`)
- `GET/PUT /admin/settings`
- `POST /admin/settings/test-smtp`
- `POST /admin/system/clear-cache`
- `POST /admin/currencies` | `PUT /admin/currencies/{id}` | `POST /admin/currencies/{id}/toggle`
- `POST /admin/taxes` | `PUT /admin/taxes/{id}` | `POST /admin/taxes/{id}/toggle` | `DELETE /admin/taxes/{id}`
- `GET/POST /admin/languages` | `PUT /admin/languages/{id}` | `POST /admin/languages/{id}/toggle` | `DELETE /admin/languages/{id}`

---

## 7. Complete File Map for `ecommerceNext`

### Backend (`D:\xampp82\htdocs\ecommerceNext\`)
- **Update**:
  - `routes/api_v1.php`
  - `app/Http/Controllers/Api/V1/BootstrapController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminSettingsController.php`
- **Create**:
  - `app/Http/Controllers/Api/V1/AiAssistantController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminWebsiteSetupController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminAiDashboardController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminAiProviderController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminAiFeatureController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminAiPromptController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminAiReportController.php`
  - `app/Http/Controllers/Api/V1/Admin/AdminAiConversationController.php`
  - `app/Models/AI/*.php`
  - `app/Services/AI/**/*.php`
  - `app/Exports/AiReportExcelExport.php`
  - `database/migrations/*_create_ecomercenext_ai_system_tables.php`
  - `database/migrations/*_create_ai_report_tables.php`

### Frontend (`D:\xampp82\htdocs\ecommerceNext\frontend\src\`)
- **Update**:
  - `app/(admin)/admin/layout.tsx`
  - `app/(admin)/admin/settings/page.tsx`
  - `app/(storefront)/layout.tsx`
  - `app/(storefront)/page.tsx`
  - `components/storefront/HomepageRenderer.tsx`
  - `components/layout/StorefrontHeader.tsx`
  - `components/layout/StorefrontFooter.tsx`
  - `types/index.ts`
- **Create**:
  - `app/(storefront)/ai-assistant/page.tsx`
  - `components/ai/*.tsx` (`AiAssistantDrawer`, `AiAssistantWorkspace`, `AiContextualTrigger`, `AiProductCard`, `AiGarageCard`, `AiComparisonExplainer`, `AiFormattedMessage`, `AiMarkdownText`, `AiSafetyBanner`)
  - `components/storefront/EcomerceNextMotionHomepage.tsx`
  - `components/storefront/NapaProHomepage.tsx`
  - `components/storefront/HomepageTemplateLayouts.tsx`
  - `components/ui/LazyRevealSection.tsx`
  - `app/(admin)/admin/ai/**/page.tsx` (all 13 AI admin pages + `[uuid]` detail pages)
  - `components/admin/ai/AiAdminNavBar.tsx` & `AiReportDocumentView.tsx`
  - `app/(admin)/admin/website/**/page.tsx` (all 9 new Website Setup pages alongside `/admin/ecomercenext/homepage`)
  - `components/admin/website/*.tsx` (`WebsiteSetupPrimitives`, `HomepageTemplatePreview`, `HeaderTemplatePreview`, `AuthLayoutPreview`)

---

## 8. Admin Sidebar Navigation Structure

Update `frontend/src/app/(admin)/admin/layout.tsx` with these three groups:

- **AI Management** (`/admin/ai`):
  - AI Dashboard, AI Chat History, AI Report Generator, AI Report History, Saved Report Templates, Provider Settings, Model Management, AI Feature Configuration, Prompt Management, Usage & Analytics, API Logs, Cost Management, Safety Configuration
- **Website Setup** (`/admin/website/select-homepage`):
  - Select Homepage, Select Header, ecomerceNext Homepage (`/admin/ecomercenext/homepage`), Homepage Settings, Authentication Layout & Settings, Header Settings, Header Menu, Footer, Pages, Appearance
- **Setup & Configurations** (`/admin/settings`):
  - Languages (`/admin/languages`), Currency, Vat & TAX, SMTP Settings, Order Configuration, File System & Cache Configuration, Social media Logins, Facebook, Google, General Configuration

---

## 9. Ready-to-Use AI Implementation Prompt

Paste the prompt below into your AI coding assistant when working in `D:\xampp82\htdocs\ecommerceNext` (or adjust the stack header for another e-commerce project):

```markdown
You are a senior full-stack architect. Implement the four modules documented in `docs/ECOMERCENEXT_MODULES_GUIDE.md` in this project (`D:\xampp82\htdocs\ecommerceNext` — Laravel API v1 backend + Next.js App Router TypeScript frontend).

Follow these rules:
1. Match existing conventions: `apiClient`, React Query, `ApiResponse<T>`, Tailwind CSS, and bilingual EN/AR (`isArabic`) RTL/LTR support.
2. Implement in order:
   - Step 1: Database migrations, `app/Models/AI/*`, and `app/Services/AI/*` (provider-agnostic gateway, encrypted credentials, SSRF validator, prompt injection guard, domain tools, and read-only SQL report pipeline with PDF/Excel export).
   - Step 2: Backend controllers (`AiAssistantController`, `AdminAi*Controller`, `AdminWebsiteSetupController`), `AdminSettingsController` updates, `BootstrapController` (`website` + `ai` payload), and `routes/api_v1.php`.
   - Step 3: Frontend `types/index.ts`, Storefront AI Assistant (`AiAssistantDrawer`, `/ai-assistant`, `components/ai/*`), and Dynamic Multi-Template Homepage (`HomepageRenderer`, `EcomerceNextMotionHomepage`, `NapaProHomepage`, `HomepageTemplateLayouts`, `LazyRevealSection`).
   - Step 4: Admin UI for all 13 AI Management pages (`/admin/ai/*`), all 10 Website Setup pages (`/admin/website/*` + `/admin/ecomercenext/homepage`), all 10 Setup & Configurations tabs (`/admin/settings?tab=...` + `/admin/languages`), and `app/(admin)/admin/layout.tsx` sidebar navigation.
3. Verify with `php artisan migrate`, `php artisan route:list`, and `npm run build` inside `frontend/` with zero TypeScript or build errors.
```

---

## 10. Verification Checklist

- [ ] `php artisan migrate` succeeds cleanly on a fresh or existing database.
- [ ] `php artisan route:list --path=api/v1` shows all `/ai/*`, `/admin/ai/*`, `/admin/website/*`, and `/admin/settings/*` routes.
- [ ] `GET /api/v1/bootstrap` returns both `data.website` and `data.ai`.
- [ ] Switching homepage template in `/admin/website/select-homepage` updates `/` dynamically and `?preview_homepage=<key>&embed=1` renders in iframe preview.
- [ ] `/admin/settings?tab=smtp` sends a test email via `POST /api/v1/admin/settings/test-smtp`.
- [ ] Storefront `AiAssistantDrawer` and `/ai-assistant` stream responses when master toggle is enabled and hide/disable cleanly when turned off.
- [ ] `cd frontend && npm run build` completes with zero TypeScript or Next.js build errors.
