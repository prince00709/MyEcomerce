/* ==========================================================================
   ecomerceNext Admin Panel UI Interactions
   ========================================================================== */
(function ($) {
    'use strict';

    $(function () {
        // Restore desktop collapsed sidebar preference
        if (window.innerWidth >= 1200 && localStorage.getItem('sg_admin_sidebar_collapsed') === '1') {
            $('body').addClass('sg-admin-collapsed');
            $('.admin-sidebar-toggle').attr('aria-expanded', 'false');
        }

        // Desktop sidebar collapse toggle
        $(document).on('click', '.admin-sidebar-toggle', function (e) {
            e.preventDefault();
            var collapsed = $('body').toggleClass('sg-admin-collapsed').hasClass('sg-admin-collapsed');
            $(this).attr('aria-expanded', collapsed ? 'false' : 'true');
            localStorage.setItem('sg_admin_sidebar_collapsed', collapsed ? '1' : '0');
        });

        // Mobile sidebar drawer toggle
        $(document).on('click', '[data-toggle="aiz-mobile-nav"]', function (e) {
            e.preventDefault();
            $('.aiz-sidebar-wrap').toggleClass('active');
            $('body').toggleClass('side-menu-open');
        });

        $(document).on('click', '.aiz-sidebar-overlay', function () {
            $('.aiz-sidebar-wrap').removeClass('active');
            $('body').removeClass('side-menu-open');
        });

        // Auto-highlight active link & expand its parent submenu
        var currentUrl = window.location.href.split('#')[0].replace(/\/$/, '');
        $('#main-menu a.aiz-side-nav-link').each(function () {
            var href = ($(this).attr('href') || '').split('#')[0].replace(/\/$/, '');
            if (href && href !== 'javascript:void(0);' && href === currentUrl) {
                $(this).addClass('active');
                $(this).parents('.aiz-side-nav-item').addClass('mm-active');
                $(this).parents('.aiz-side-nav-list.level-2').addClass('mm-show');
            }
        });

        // Smooth accordion toggle for parent menu items
        $(document).on('click', '#main-menu .aiz-side-nav-link', function (e) {
            var $item = $(this).closest('.aiz-side-nav-item');
            var $sub = $item.children('.aiz-side-nav-list.level-2');
            if (!$sub.length) return;

            var href = $(this).attr('href') || '';
            if (href === '#' || href === 'javascript:void(0);' || href === '') {
                e.preventDefault();
                if ($('body').hasClass('sg-admin-collapsed') && window.innerWidth >= 1200) {
                    $('body').removeClass('sg-admin-collapsed');
                    localStorage.setItem('sg_admin_sidebar_collapsed', '0');
                }
                var isOpen = $item.hasClass('mm-active');
                $item.siblings('.aiz-side-nav-item.mm-active').removeClass('mm-active')
                    .children('.aiz-side-nav-list.level-2').removeClass('mm-show');
                $item.toggleClass('mm-active', !isOpen);
                $sub.toggleClass('mm-show', !isOpen);
            }
        });
    });
})(window.jQuery || function () {});
