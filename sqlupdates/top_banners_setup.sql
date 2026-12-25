-- Top Banners Table Creation and Setup SQL
-- Run this SQL manually if migration is not used

-- Create top_banners table
CREATE TABLE IF NOT EXISTS `top_banners` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert sample banner data (optional)
INSERT INTO `top_banners` (`id`, `content`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'EST. 2005 - Celebrating 20 Years Made Better', 0, 1, NOW(), NOW()),
(2, 'Free Shipping on Orders Over $50', 1, 1, NOW(), NOW()),
(3, 'New Collection Available Now', 2, 1, NOW(), NOW());

-- Add top_banner_visibility setting to business_settings
INSERT INTO `business_settings` (`type`, `value`, `lang`, `created_at`, `updated_at`) 
VALUES ('top_banner_visibility', '1', NULL, NOW(), NOW())
ON DUPLICATE KEY UPDATE `value` = '1', `updated_at` = NOW();

