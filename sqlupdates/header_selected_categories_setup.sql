-- Header Selected Categories Setting Setup SQL
-- Run this SQL manually if migration is not used

-- Insert header_selected_categories setting to business_settings table
-- This setting stores the IDs of selected categories for header navigation (max 2)
INSERT INTO `business_settings` (`type`, `value`, `lang`, `created_at`, `updated_at`) 
VALUES ('header_selected_categories', '[]', NULL, NOW(), NOW())
ON DUPLICATE KEY UPDATE `updated_at` = NOW();

-- Note: The value is stored as JSON array of category IDs
-- Example: '[1, 2]' means categories with ID 1 and 2 are selected
-- Empty array '[]' means no categories are selected (will fallback to first 2)

