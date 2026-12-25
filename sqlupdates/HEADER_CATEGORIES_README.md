# Header Selected Categories - Database Setup

## Overview
This feature allows administrators to select which 2 categories appear in the header navigation menu.

## Database Structure

### Business Settings Table
The selected categories are stored in the existing `business_settings` table:
- **Type**: `header_selected_categories`
- **Value**: JSON array of category IDs (e.g., `[1, 2]`)
- **Lang**: NULL (not language-specific)

## Migration

### Run Migration (Recommended)
```bash
php artisan migrate
```

This will automatically:
- Insert the `header_selected_categories` setting with an empty array `[]` as default value
- Skip if the setting already exists

### Manual SQL Insertion

If you prefer to run SQL manually, execute:

```sql
-- Insert header_selected_categories setting
INSERT INTO `business_settings` (`type`, `value`, `lang`, `created_at`, `updated_at`) 
VALUES ('header_selected_categories', '[]', NULL, NOW(), NOW())
ON DUPLICATE KEY UPDATE `updated_at` = NOW();
```

Or use the provided SQL file:
```bash
# Execute the SQL file
mysql -u your_username -p your_database < sqlupdates/header_selected_categories_setup.sql
```

## Model

The `BusinessSetting` model doesn't need any updates - it already handles all types of values including JSON.

## Usage

1. **Admin Panel**: Go to `http://localhost/vibes/admin/website/header`
2. **Select Categories**: Check up to 2 parent categories from the list
3. **Save**: Click "Save Categories" button
4. **Frontend**: Selected categories will appear in the navigation menu

## Value Format

- **Empty/No Selection**: `[]` - Will fallback to first 2 categories
- **With Selection**: `[1, 2]` - Categories with IDs 1 and 2 will be shown
- **Single Selection**: `[5]` - Only category with ID 5 will be shown

## Notes

- Maximum 2 categories can be selected
- Only parent categories (level 0) can be selected
- Child categories automatically appear in mega menu on hover
- Categories maintain their selection order in navigation

