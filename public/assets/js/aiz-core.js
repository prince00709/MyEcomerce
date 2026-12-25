/* ==========================================================================
   ecomerceNext / AIZ Core Compatibility & Toast Notifications
   ========================================================================== */
(function (window, document) {
    'use strict';

    window.AIZ = window.AIZ || {};
    window.AIZ.data = window.AIZ.data || {
        csrf: document.querySelector('meta[name="csrf-token"]')?.content || '',
        appUrl: document.querySelector('meta[name="app-url"]')?.content || '',
    };
    window.AIZ.local = window.AIZ.local || {};

    function ensureToastStack() {
        let stack = document.getElementById('sgToastStack');
        if (!stack) {
            stack = document.createElement('div');
            stack.id = 'sgToastStack';
            stack.className = 'sg-toast-stack';
            stack.setAttribute('aria-live', 'polite');
            document.body.appendChild(stack);
        }
        return stack;
    }

    function showToast(type, message, options) {
        if (!message) return;
        const opts = options || {};
        const stack = ensureToastStack();
        const toast = document.createElement('div');
        const normalizedType = ['success', 'danger', 'warning', 'info'].includes(type) ? type : 'info';
        toast.className = `sg-toast sg-toast--${normalizedType}`;

        const iconMap = {
            success: 'las la-check-circle',
            danger: 'las la-exclamation-circle',
            warning: 'las la-exclamation-triangle',
            info: 'las la-info-circle',
        };

        const iconHtml = `<span class="sg-toast__icon"><i class="${iconMap[normalizedType]}"></i></span>`;
        const textHtml = `<div class="sg-toast__body"><div class="sg-toast__msg">${message}</div>${
            opts.subtext ? `<div class="sg-toast__sub">${opts.subtext}</div>` : ''
        }</div>`;
        const actionHtml = opts.actionLabel
            ? `<button type="button" class="sg-toast__action">${opts.actionLabel}</button>`
            : '';
        const closeHtml = `<button type="button" class="sg-toast__close" aria-label="Close"><i class="las la-times"></i></button>`;

        toast.innerHTML = iconHtml + textHtml + actionHtml + closeHtml;

        const dismiss = () => {
            if (!toast.parentNode) return;
            toast.classList.remove('is-visible');
            setTimeout(() => toast.remove(), 220);
        };

        toast.querySelector('.sg-toast__close')?.addEventListener('click', dismiss);
        if (opts.actionLabel && typeof opts.onAction === 'function') {
            toast.querySelector('.sg-toast__action')?.addEventListener('click', () => {
                opts.onAction();
                dismiss();
            });
        }

        stack.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add('is-visible'));

        const duration = typeof opts.duration === 'number' ? opts.duration : 3600;
        if (duration > 0) {
            setTimeout(dismiss, duration);
        }
        return toast;
    }

    window.AIZ.plugins = Object.assign(window.AIZ.plugins || {}, {
        notify: function (type, message, options) {
            return showToast(type, message, options);
        },
        bootstrapSelect: function () {},
        slickCarousel: function () {},
        fooTable: function () {},
        tagify: function () {},
        textEditor: function () {},
        dateRange: function () {},
        timePicker: function () {},
    });

    window.AIZ.extra = Object.assign(window.AIZ.extra || {}, {
        plusMinus: function () {},
        refreshHash: function () {},
    });

    window.sgToast = showToast;
})(window, document);
