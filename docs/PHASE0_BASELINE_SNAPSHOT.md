# Phase 0 Baseline Snapshot & Verification Report

- **Date:** 30 December 2026
- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ `8bc4e8e`)
- **Runtime:** PHP `8.3.38` (`C:\xampp8.2\php\php.exe`), Node `v20.19.6`, Next.js `16.5.3`, Laravel `^13.0`, MySQL/MariaDB (XAMPP)

---

## 1. Tasks 0.2 & 0.3 — Test Database Isolation & Safety Guard (Completed First)
- **`phpunit.xml` (line 15):** Updated `DB_DATABASE` from `myecomerce_db_test` → **`db_ecommerce_test`**.
- **`tests/TestCase.php` (lines 14–25):** Hardened `setUp()` safety guard to throw `\RuntimeException` if `$activeDb` is empty, `'db_ecommerce'`, `'myecomerce_db'`, or does **not** end with `'_test'`.
- **Live Guard Rejection Proof (executed via `Tests\TestCase::setUp()` probe, exit `0`):**

```text
REJECTED (db_ecommerce): Safety guard: refusing to run PHPUnit against non-test/live database 'db_ecommerce'. Database name must end with '_test' (expected 'db_ecommerce_test').
REJECTED (myecomerce_db): Safety guard: refusing to run PHPUnit against non-test/live database 'myecomerce_db'. Database name must end with '_test' (expected 'db_ecommerce_test').
REJECTED (): Safety guard: refusing to run PHPUnit against non-test/live database ''. Database name must end with '_test' (expected 'db_ecommerce_test').
REJECTED (production_live): Safety guard: refusing to run PHPUnit against non-test/live database 'production_live'. Database name must end with '_test' (expected 'db_ecommerce_test').
```

---

## 2. Full External Backup & Restore Rehearsal (Completed Before Running Any Tests)
- **Backup Location (outside project, never committed):** `C:\backups\ecommerceNext_phase0_20261230_0100`
  - `db_ecommerce.sql`: **`10.01 MB`** (`--single-transaction --routines --triggers --default-character-set=utf8mb4`)
  - SHA-256: `5F03BF1135873504869906BCF1147895638D2177DD8FDA1321B59ABBC7F4FFDF`
  - `.env.backup`: copied cleanly
  - `uploads/`: **`38` files** copied from `public/uploads`
- **Owner Note:** Please also copy `C:\backups\ecommerceNext_phase0_20261230_0100` to an encrypted off-machine location (e.g., encrypted zip on external drive / cloud).

### Live (`db_ecommerce`) vs Restored Test (`db_ecommerce_test`) Verification
| Metric | `db_ecommerce` (Live) | `db_ecommerce_test` (Restored) | Match? |
| :--- | :-: | :-: | :-: |
| Total Tables | `169` | `169` | **100% Match** |
| Non-InnoDB Tables | `1` (`countries` — `MyISAM`, `utf8_unicode_ci`) | `1` (`countries` — `MyISAM`, `utf8_unicode_ci`) | **100% Match** |
| `products` | `86` | `86` | **100% Match** |
| `product_stocks` | `86` | `86` | **100% Match** |
| `orders` | `0` *(owner confirmed demo only)* | `0` | **100% Match** |
| `users` | `8` | `8` | **100% Match** |
| `modules` | `60` | `60` | **100% Match** |
| `currencies` | `26` | `26` | **100% Match** |
| `wholesale_prices` | `72` | `72` | **100% Match** |
| `flash_deal_products` | `8` | `8` | **100% Match** |
| `cities` | `47,940` | `47,940` | **100% Match** |
| `translations` | `40,559` | `40,559` | **100% Match** |

### Bangla & Arabic UTF-8 Integrity in `db_ecommerce_test`
- `bd` (Bangla): `বিভাগ` (HEX: `E0A6ACE0A6BFE0A6ADE0A6BEE0A697` — intact UTF-8)
- `sa` (Arabic): `كل الفئات` (HEX: `D983D98420D8A7D984D981` — intact UTF-8)

---

## 3. Baseline Automated Test & Build Results
| Check | Command | Status | Exact Output |
| :--- | :--- | :-: | :--- |
| **PHPUnit (Backend)** | `C:\xampp8.2\php\php.exe vendor/bin/phpunit` (against `db_ecommerce_test`) | **PASS** | **`64 / 64` tests, `856` assertions, `0` failures (`18.85s`)** |
| **TypeScript Check** | `cd frontend && npx tsc --noEmit` | **PASS** | **Exit code `0`, `0` errors** |
| **Next.js Production Build** | `cd frontend && npm run build` | **PASS** | **Exit code `0`** |
| **Vitest (Frontend)** | `cd frontend && npm run test` | **PASS (after compatibility fix — see §3.1 & §3.2)** | **`1` test file passed, `5 / 5` tests passed (`3.11s`, exit `0`)** |

### 3.1 Preserved Original Vitest Baseline Failure (Before Fix)

- **Captured:** 30 December 2026 (prior to any dependency modification)
- **Environment:** Node `v20.19.6`, npm `10.8.2`, Windows (`C:\xampp8.2\htdocs\ecommerceNext\frontend`), no `.nvmrc` / `.node-version` / `.github` CI workflow yet.
- **Installed Pre-Fix Versions & Engine Requirements:**
  - `next@16.5.3` → `engines.node: ">=20.9.0"` (compatible)
  - `vite@8.4.5` → `engines.node: "^20.19.0 || >=22.12.0"` (compatible)
  - `vitest@5.1.2` → `engines.node: "^22.12.0 || ^24.0.0 || >=26.0.0"` (**incompatible with Node 20.19.6**)
  - `jsdom@31.3.0` → `engines.node: "^22.22.2 || ^24.15.0 || >=26.0.0"` (**incompatible with Node 20.19.6**)
  - `@testing-library/jest-dom@8.0.0` → `engines.node: ">=22"`, `peerOptional vitest@">=5 <6"` (**incompatible with Node 20.19.6**)
  - `undici@8.14.1` (transitive via `jsdom@31.3.0`) → `engines.node: ">=22.19.0"` (**crashes on Node 20.19.6**)
- **Dependency Chain:** `frontend@0.1.0` → `jsdom@31.3.0` → `undici@8.14.1`
- **Root Cause:** `undici@8.14.1` (`lib/interceptor/decompress.js:78`) calls `createZstdDecompress.bind(...)` at module load time, which requires Node.js `>=22.19.0` (`zlib.createZstdDecompress` is `undefined` in Node `v20.19.6`).
- **Exact Original Error Output:**

```text
> frontend@0.1.0 test
> vitest run

 RUN  v5.1.2 C:/xampp8.2/htdocs/ecommerceNext/frontend

⎯⎯⎯⎯⎯⎯ Unhandled Error ⎯⎯⎯⎯⎯⎯⎯
Error: [vitest-pool]: Failed to start forks worker for test files
C:/xampp8.2/htdocs/ecommerceNext/frontend/src/test/storefront.test.tsx.
 ❯ node_modules/vitest/dist/chunks/index.6pLw0FLK.js:6039:94
 ❯ process.processTicksAndRejections node:internal/process/task_queues:95:5
 ❯ Pool.schedule node_modules/vitest/dist/chunks/index.6pLw0FLK.js:6039:5
Caused by: TypeError: Cannot read properties of undefined (reading 'bind')
 ❯ Object.<anonymous> node_modules/undici/lib/interceptor/decompress.js:78:30
 ❯ Module._compile node:internal/modules/cjs/loader:1521:14
 ❯ Module._extensions..js node:internal/modules/cjs/loader:1623:10
 ❯ Module.load node:internal/modules/cjs/loader:1266:32
 ❯ Module._load node:internal/modules/cjs/loader:1289:19
 ❯ require node:internal/modules/helpers:182:18
 ❯ Object.<anonymous> node_modules/undici/index.js:56:15

 Test Files  no tests
      Tests  no tests
     Errors  1 error
```

### 3.2 Vitest Compatibility Fix Applied (Lowest-Risk Dev-Dependency Alignment)

- **Strategy:** Align only the 3 dev-only test runner packages (`vitest`, `jsdom`, `@testing-library/jest-dom`) to their latest Node `>=20.19.0` + `vite@8` officially-supported versions, and declare `"engines": { "node": ">=20.19.0" }` in `frontend/package.json`. Zero runtime dependencies, zero application code, and zero test assertions were modified. Works cleanly on both Node 20 LTS (`v20.19.6`) and Node 22/24 LTS.
- **Exact Changes Made:**
  - `frontend/package.json`:
    - Added `"engines": { "node": ">=20.19.0" }`
    - `vitest`: `"^5.1.2"` → `"^4.1.4"`
    - `jsdom`: `"^31.3.0"` → `"^27.4.0"`
    - `@testing-library/jest-dom`: `"^8.0.0"` → `"^6.9.1"`
  - `frontend/package-lock.json`: Updated via `npm install --no-audit --no-fund` (`0` `EBADENGINE` warnings, `0` `ERESOLVE` peer conflicts).
- **Post-Fix Environment & Installed Dependency Versions:**
  - Node.js: `v20.19.6` · npm: `10.8.2`
  - `vitest@4.1.12` (`engines.node: "^20.0.0 || ^22.0.0 || >=24.0.0"`, `peerDependencies.vite: "^6 || ^7 || ^8"`)
  - `jsdom@27.4.0` (`engines.node: "^20.19.0 || ^22.12.0 || >=24.0.0"`, `undici`: not installed)
  - `@testing-library/jest-dom@6.9.1` (`engines.node: ">=14"`)
  - `@testing-library/react@16.3.3` (`engines.node: ">=18"`)
  - `vite@8.4.5` (`engines.node: "^20.19.0 || >=22.12.0"`)
  - `next@16.5.3` (`engines.node: ">=20.9.0"`)
  - `react@19.3.1` (`engines.node: ">=0.10.0"`)
- **Final Post-Fix Verification Results:**
  - `npm run test` (`vitest run`): **PASS** — `Test Files 1 passed (1)`, `Tests 5 passed (5)` in `3.11s` (`src/test/storefront.test.tsx`, exit `0`).
  - `npx tsc --noEmit`: **PASS** — `0` errors (exit `0`).
  - `npm run build`: **PASS** — clean production build (exit `0`).
  - `C:\xampp8.2\php\php.exe vendor/bin/phpunit` (against `db_ecommerce_test`): **PASS** — `64 / 64` tests, `856` assertions (backend untouched).

---

## 4. Git Secret Scan Results
- **`.env` tracked in Git history:** **None found** (`git log --all --stat -- ".env"` returned `0` commits).
- **Hardcoded API keys / cloud keys (`sk-`, `AIza`, `AKIA`, `ghp_`, real PEM keys):** **None found** in tracked files. *(The only PEM matches are dynamic runtime header wrapper strings in `app/Services/PaymentGatewayService.php:448,452` and `app/Utility/NagadUtility.php:41,74`.)*
- **Legacy SQL files in Git:** `sqlupdates/*.sql` (117 Active eCommerce upgrade scripts) are tracked from initial commit `15c4041`; no live DB dumps or `.env` backups are tracked.

---

## 5. Browser Verification Note
- Live browser checks for Product, Order, Bundle, and Stock flows were **not executed in Phase 0** (per owner's note, manual browser walkthrough of Product, Order, Bundle, and Stock is recommended before starting Phase 1).
