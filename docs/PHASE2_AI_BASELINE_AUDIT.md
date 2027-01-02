# EcommerceNext — Phase 2 AI Baseline Capability Audit

- **Date:** 2 January 2027
- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ `28c2c26`, built atop Phase 1 completion `60d098b`)
- **Database Guard Verified:** `DB_DATABASE=db_ecommerce` rejected with `EXIT=2` (`tests/TestCase.php`); live `db_ecommerce` untouched.
- **Pre-Flight Baseline:** PHPUnit `142/142` (`2,110` assertions on `db_ecommerce_test`), Vitest `14/14` (`5/5` files), TypeScript `0` errors.
- **Purpose:** Classify every existing AI capability before making any Phase 2 Group D changes, and align Phase 2 vs. Step 18 / Wave 2 scope with `docs/master_plan_v8.md`.

---

## 1. Existing AI Architecture Inventory

### Backend (`app/Services/AI/`, `app/Http/Controllers/Api/V1/`, `app/Models/AI/`)
- **Providers (5):** `OpenAiProvider`, `AnthropicProvider`, `GeminiProvider`, `DeepSeekProvider`, `CustomOpenAiCompatibleProvider`, coordinated via `AiProviderFactory`, `AiGatewayService`, `AiCredentialService`, and `EndpointSecurityValidator`.
- **Governance & Guardrails:** `AiConfigService`, `AiQuotaService`, `PromptInjectionGuard`, `PromptManagementService`, `AiSafetyEvent`, `AiRequestLog`, `AiUsageRecord`, `AiModelPricing`.
- **Storefront AI Controller (`AiAssistantController` — 12 routes under `/api/v1/ai/*`):** `status`, `conversations` (list/create/show/delete), `sendMessage`, `streamMessage` (SSE), `identifyImage`, `explainCompatibility`, `explainComparison`, `recommendGarages`, `trackRecommendationClick`.
- **Storefront AI Tools (5):** `AiCatalogToolService`, `AiComparisonToolService`, `AiCompatibilityToolService`, `AiImageIdentificationService`, `AiGarageToolService`, plus `AutomotiveSafetyService`.
- **Admin AI Controllers (6 — 40+ routes under `/api/v1/admin/ai/*`, guarded by `module:ai` & `permission:manage_ai_tools`):** `AdminAiDashboardController`, `AdminAiProviderController`, `AdminAiFeatureController`, `AdminAiPromptController`, `AdminAiReportController`, `AdminAiConversationController`.
- **SQL Executive Report Pipeline (8 services):** `ReportSchemaCatalogService`, `ReportIntentService`, `ReportRelationshipPathService`, `ReportQueryValidator`, `ReportQueryExecutor`, `ReportGenerationPipelineService`, `ReportFormatterService`, `ReportExportService` (PDF via `mpdf` — kept until `R10` in Step 9/18; Excel via `maatwebsite/excel`).
- **Eloquent Models (16):** `AiConversation`, `AiConversationMessage`, `AiFeatureSetting`, `AiGeneratedReport`, `AiModel`, `AiModelPricing`, `AiPromptTemplate`, `AiPromptVersion`, `AiProvider`, `AiRecommendationRecord`, `AiReportGenerationStep`, `AiReportSavedTemplate`, `AiReportSchemaCatalog`, `AiRequestLog`, `AiSafetyEvent`, `AiSetting`, `AiUsageRecord`.
- **Frontend:** `frontend/src/app/(storefront)/ai-assistant/page.tsx`, `frontend/src/components/ai/*` (9 components including `AiGarageCard.tsx`), `frontend/src/components/admin/ai/*`, and 13 Admin AI pages under `frontend/src/app/(admin)/admin/ai/*`.

---

## 2. Capability Classification Matrix

| Capability | Classification | Current Backend / Frontend | Identified Defects / Coupling | Phase 2 Action | Master Plan Target |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Multi-Provider Gateway & Credential Encryption** | `WORKING` | `AiGatewayService`, 5 providers, `AiCredentialService`, `EndpointSecurityValidator`, `/admin/ai/providers`, `/admin/ai/models` | Preserve as-is; keep API keys encrypted & never exposed to frontend | Preserve & verify | Active |
| **Usage, Cost & Quota Tracking** | `WORKING` | `AiQuotaService`, `AiUsageRecord`, `AiRequestLog`, `AiModelPricing`, `/admin/ai/usage`, `/admin/ai/costs`, `/admin/ai/logs` | Preserve as-is; verify general commerce usage logging | Preserve & verify | Active |
| **Prompt Versioning & Publishing** | `WORKING` | `PromptManagementService`, `AiPromptTemplate`, `AiPromptVersion`, `AdminAiPromptController`, `/admin/ai/prompts` | Default fallback prompts & UI copy reference automotive spare parts & SAR | Pivot fallback prompts & UI examples to general multi-category eCommerce | Phase 2 Group D |
| **Prompt Injection & Endpoint Security** | `WORKING` | `PromptInjectionGuard`, `EndpointSecurityValidator`, `AiSafetyEvent` | `/admin/ai/safety` UI & overview tied to `AutomotiveSafetyService` | Preserve security guardrails; remove automotive safety coupling | Phase 2 Group D |
| **Modular AI ON/OFF Switchboard** | `NEEDS IMPROVEMENT` | `ModuleManager` (only 3 keys: `ai`, `ai.assistant`, `ai.reports`) vs `AiFeatureSetting` (8 keys, 3 automotive) | Not bidirectionally synced; individual AI tools (`visual_search`, `compatibility`, `comparison`, `voice`, `multilingual`) lack dedicated `ModuleManager` sub-modules & route/tool enforcement | Unify `ModuleManager` ↔ `AiConfigService` / `AiFeatureSetting` across all 8 modular keys (`ai` master + 7 child modules) with bidirectional sync, route guards, orchestrator tool checks & UI visibility | Phase 2 Group D |
| **Storefront AI Shopping Assistant & Catalog Search** | `NEEDS IMPROVEMENT` | `AiAssistantController`, `AiAssistantOrchestrator`, `AiDomainScopeService`, `AiCatalogToolService`, `AiAssistantWorkspace.tsx` | Hardcoded `SYMPTOM_PART_MAP` (auto parts), `KSA_CITIES`, `AUTOMOTIVE_KEYWORDS`, `vehicle_fitments` queries, `get_setting()` direct calls | Refactor to general eCommerce shopping assistant (budget, category, brand, attributes, stock/visibility), remove automotive & Saudi hardcoding, use `App\Support\Settings` | Phase 2 Group D |
| **AI Product Comparison** | `NEEDS IMPROVEMENT` | `AiComparisonToolService`, `POST /api/v1/ai/compare/explain`, `AiComparisonExplainer.tsx` | Hardcodes `public_unit_price_sar`, `oem_number`, `part_number`, `part_type` | Refactor to dynamic store currency + general product specs/brand/category/stock/warranty/seller | Phase 2 Group D |
| **AI Product Compatibility** | `NEEDS IMPROVEMENT` | `AiCompatibilityToolService`, `POST /api/v1/ai/compatibility/explain` | Hard-coupled to `VehicleMake`, `VehicleModel`, `VehicleEngine`, `ProductVehicleFitment` | Replace vehicle fitment logic with general product category, attribute, and bundle compatibility using real catalog data | Phase 2 Group D |
| **AI Visual Search / Image Identification** | `NEEDS IMPROVEMENT` | `AiImageIdentificationService`, `POST /api/v1/ai/identify-image` | Coupled to `AutomotiveSafetyService` & automotive spare-part JSON schema/prompts | Decouple from `AutomotiveSafetyService`, pivot prompt & catalog matching to general products while preserving magic-byte/MIME/size checks & low-confidence honesty | Phase 2 Group D |
| **AI Executive SQL Report Engine** | `NEEDS IMPROVEMENT` | `AdminAiReportController`, `Report*Service` (8 services), `/admin/ai/reports*` | `ReportSchemaCatalogService` exposes `vehicle_*` tables; `ReportFormatterService`/`ReportExportService` hardcode `SAR`; denylist missing `two_factor_secret` / `two_factor_recovery_codes` | Strip `vehicle_*` schema & Saudi/SAR hardcoding, use dynamic store currency, harden denylist (keep `mpdf` until `R10` in Step 9/18) | Phase 2 Group D |
| **Garage Recommendations & Automotive Safety** | `REMOVE` | `GET /api/v1/ai/garages/recommend`, `AiGarageToolService`, `AutomotiveSafetyService`, `AiGarageCard.tsx`, `FEATURE_GARAGE_RECOMMENDATIONS` | 100% automotive/Saudi workshop feature | Delete route, services, component, and feature constant completely | Phase 2 Group D |
| **Seller AI Assistant (`ai.seller_assistant`)** | `MISSING` | None (`/api/v1/seller/ai/*` does not exist) | Requires Phase 3 (`DECIMAL(20,4)`), Step 4 (Warehouses), Step 5 (WAC COGS), Step 16 (Reports) to avoid rework | Document honestly; plug into Phase 2 modular switchboard in **Step 18 (Wave 1)** | Step 18 (Wave 1) |
| **Customer Order Support AI (`ai.order_support`)** | `MISSING` | None | Requires Step 8 (3-axis Order FSM) & Step 14 (Support escalation) | Document honestly; plug into Phase 2 modular switchboard in **Step 18 (Wave 1)** | Step 18 (Wave 1) |
| **Inventory / Margin / Demand Forecasting BI (`ai.inventory_intel`)** | `MISSING` | None | Requires Phase 3 (`DECIMAL(20,4)`), Step 4 (`warehouse_stocks`), Step 5 (`purchase_orders` / WAC COGS) | Document honestly; implement over real schema in **Step 18 (Wave 1)** | Step 18 (Wave 1) |
| **AI Product Content Studio (`ai.content_studio`)** | `MISSING` | None | Explicitly `Wave 2 [P2]` in `docs/master_plan_v8.md` (strictly after all 12 P1 launch features) | Document honestly; implement in **Step 18 `[P2]` (Wave 2)** | Wave 2 `[P2]` |
| **Vector / Embedding Semantic Search** | `MISSING` | None | Explicitly parked in `docs/LATER.md` | Keep parked until catalog scale justifies vector infrastructure | `LATER.md` |

---

## 3. Existing Test Coverage & Gaps

- Existing automated tests have minimal direct coverage of AI tool isolation, general-commerce prompt behavior, and per-module AI ON/OFF enforcement.
- Phase 2 Group E will add dedicated automated backend (`Phase2CleanupTest.php`) and frontend (`phase2-cleanup.test.ts`) regression coverage verifying:
  - Deleted automotive AI route (`/api/v1/ai/garages/recommend` → `404`) and classes.
  - Per-module AI ON/OFF toggling (`ai` master + all 7 child modules) syncing between `ModuleManager` and `AiFeatureSetting` and enforcing route/tool blocks.
  - General commerce catalog search, product comparison, attribute/bundle compatibility, image validation, dynamic-currency SQL report schema without `vehicle_*` tables, and Admin AI RBAC (`403` for unauthorized users).
