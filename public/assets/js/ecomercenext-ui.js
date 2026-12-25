/* ==========================================================================
   ecomerceNext Auto Parts – Storefront UI Interactions
   ========================================================================== */
(function () {
    'use strict';

    const isRtl = () => document.documentElement.getAttribute('dir') === 'rtl';

    function initStickyHeader() {
        const header = document.getElementById('sgHeader');
        if (!header) return;
        const onScroll = () => {
            header.classList.toggle('is-scrolled', window.scrollY > 12);
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    function initTopbar() {
        const bar = document.getElementById('sgTopbar');
        if (!bar) return;
        const closeBtn = bar.querySelector('[data-sg-topbar-close]');
        if (sessionStorage.getItem('sg_topbar_closed') === '1') {
            bar.classList.add('is-hidden');
        }
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                bar.classList.add('is-hidden');
                sessionStorage.setItem('sg_topbar_closed', '1');
            });
        }
        const slides = bar.querySelectorAll('.sg-topbar__slide');
        if (slides.length > 1) {
            let idx = 0;
            setInterval(() => {
                slides[idx].classList.remove('is-active');
                idx = (idx + 1) % slides.length;
                slides[idx].classList.add('is-active');
            }, 4500);
        }
    }

    function initHeroSlider() {
        const hero = document.getElementById('sgHeroSlider');
        if (!hero) return;
        const slides = hero.querySelectorAll('[data-sg-hero-slide]');
        const dots = hero.querySelectorAll('[data-sg-hero-dot]');
        if (slides.length <= 1) return;

        let idx = 0;
        let timer = null;

        const show = (next) => {
            idx = (next + slides.length) % slides.length;
            slides.forEach((s, i) => s.classList.toggle('is-active', i === idx));
            dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
        };

        const start = () => {
            stop();
            timer = setInterval(() => show(idx + 1), 6500);
        };
        const stop = () => {
            if (timer) clearInterval(timer);
        };

        dots.forEach((d, i) => {
            d.addEventListener('click', () => {
                show(i);
                start();
            });
        });

        hero.addEventListener('mouseenter', stop);
        hero.addEventListener('mouseleave', start);
        start();
    }

    function initMobileDrawer() {
        const openBtn = document.querySelector('[data-sg-drawer-open]');
        const drawer = document.getElementById('sgMobileDrawer');
        const backdrop = document.getElementById('sgMobileBackdrop');
        if (!openBtn || !drawer || !backdrop) return;

        const closeBtns = drawer.querySelectorAll('[data-sg-drawer-close]');
        const setOpen = (state) => {
            drawer.classList.toggle('is-open', state);
            backdrop.classList.toggle('is-open', state);
            document.body.style.overflow = state ? 'hidden' : '';
        };

        openBtn.addEventListener('click', () => setOpen(true));
        backdrop.addEventListener('click', () => setOpen(false));
        closeBtns.forEach((btn) => btn.addEventListener('click', () => setOpen(false)));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') setOpen(false);
        });
    }

    function initMegaMenu() {
        const navItem = document.getElementById('sgMegaNavItem');
        const panel = document.getElementById('sgMegaMenuPanel');
        const trigger = document.getElementById('sgMegaTrigger');
        if (!navItem || !panel) return;

        const tabs = Array.from(panel.querySelectorAll('[data-sg-mega-tab]'));
        const panels = Array.from(panel.querySelectorAll('.sg-megamenu__panel'));

        const activateTab = (tab) => {
            const targetId = tab.getAttribute('data-sg-mega-tab');
            tabs.forEach((t) => {
                const active = t === tab;
                t.classList.toggle('is-active', active);
                t.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            panels.forEach((p) => {
                p.classList.toggle('is-active', p.id === targetId);
            });
        };

        tabs.forEach((tab) => {
            tab.addEventListener('mouseenter', () => activateTab(tab));
            tab.addEventListener('focus', () => activateTab(tab));
        });

        if (trigger) {
            trigger.addEventListener('click', (e) => {
                if (window.innerWidth >= 992) {
                    e.preventDefault();
                    const open = navItem.classList.toggle('is-open');
                    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
                }
            });
        }

        document.addEventListener('click', (e) => {
            if (!navItem.contains(e.target)) {
                navItem.classList.remove('is-open');
                if (trigger) trigger.setAttribute('aria-expanded', 'false');
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                navItem.classList.remove('is-open');
                if (trigger) trigger.setAttribute('aria-expanded', 'false');
            }
        });
    }

    function initLiveSearch() {
        const input = document.getElementById('sgSearchInput');
        const box = document.getElementById('sgSearchResults');
        const clearBtn = document.getElementById('sgSearchClear');
        const spinner = document.getElementById('sgSearchSpinner');
        if (!input || !box) return;

        let debounce = null;
        let activeIdx = -1;
        let controller = null;
        const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';
        const url = input.dataset.ajaxUrl;
        if (!url) return;

        const syncClearBtn = () => {
            if (clearBtn) clearBtn.hidden = input.value.trim().length === 0;
        };
        syncClearBtn();

        const getItems = () => Array.from(box.querySelectorAll('[data-sg-search-item]'));
        const setFocused = (idx) => {
            const items = getItems();
            items.forEach((el, i) => el.classList.toggle('is-focused', i === idx));
            activeIdx = idx;
            if (items[idx]) items[idx].scrollIntoView({ block: 'nearest' });
        };

        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                input.value = '';
                syncClearBtn();
                box.classList.remove('is-open');
                box.innerHTML = '';
                input.focus();
            });
        }

        input.addEventListener('input', () => {
            const q = input.value.trim();
            syncClearBtn();
            clearTimeout(debounce);
            activeIdx = -1;
            if (q.length < 2) {
                box.classList.remove('is-open');
                box.innerHTML = '';
                if (spinner) spinner.hidden = true;
                return;
            }
            if (spinner) spinner.hidden = false;
            debounce = setTimeout(() => {
                if (controller) controller.abort();
                controller = new AbortController();
                fetch(url, {
                    method: 'POST',
                    signal: controller.signal,
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                        'X-CSRF-TOKEN': csrf,
                        'X-Requested-With': 'XMLHttpRequest'
                    },
                    body: new URLSearchParams({ search: q }).toString()
                })
                    .then((r) => r.text())
                    .then((html) => {
                        if (spinner) spinner.hidden = true;
                        if (html && html.trim() !== '0' && html.trim() !== '') {
                            box.innerHTML = html;
                            box.classList.add('is-open');
                        } else {
                            box.classList.remove('is-open');
                        }
                    })
                    .catch((err) => {
                        if (err && err.name === 'AbortError') return;
                        if (spinner) spinner.hidden = true;
                        box.classList.remove('is-open');
                    });
            }, 200);
        });

        input.addEventListener('focus', () => {
            if (input.value.trim().length >= 2 && box.innerHTML.trim() !== '') {
                box.classList.add('is-open');
            }
        });

        input.addEventListener('keydown', (e) => {
            if (!box.classList.contains('is-open')) return;
            const items = getItems();
            if (!items.length) return;

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setFocused((activeIdx + 1) % items.length);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setFocused(activeIdx <= 0 ? items.length - 1 : activeIdx - 1);
            } else if (e.key === 'Enter' && activeIdx >= 0 && items[activeIdx]) {
                e.preventDefault();
                window.location.href = items[activeIdx].href;
            } else if (e.key === 'Escape') {
                box.classList.remove('is-open');
            }
        });

        document.addEventListener('click', (e) => {
            if (!box.contains(e.target) && e.target !== input && e.target !== clearBtn) {
                box.classList.remove('is-open');
            }
        });
    }

    function initCarousels() {
        document.querySelectorAll('[data-sg-carousel]').forEach((wrap) => {
            const track = wrap.querySelector('[data-sg-carousel-track]');
            const prev = wrap.querySelector('[data-sg-carousel-prev]');
            const next = wrap.querySelector('[data-sg-carousel-next]');
            if (!track) return;

            const scrollStep = (dir) => {
                const amount = Math.max(280, track.clientWidth * 0.78);
                const sign = isRtl() ? -dir : dir;
                track.scrollBy({ left: amount * sign, behavior: 'smooth' });
            };

            if (prev) prev.addEventListener('click', () => scrollStep(-1));
            if (next) next.addEventListener('click', () => scrollStep(1));
        });
    }

    function initCountdowns() {
        document.querySelectorAll('[data-sg-countdown]').forEach((el) => {
            const targetTs = parseInt(el.dataset.sgCountdown, 10) * 1000;
            if (!targetTs || Number.isNaN(targetTs)) return;

            const dEl = el.querySelector('[data-cd-days]');
            const hEl = el.querySelector('[data-cd-hours]');
            const mEl = el.querySelector('[data-cd-mins]');
            const sEl = el.querySelector('[data-cd-secs]');

            const tick = () => {
                const diff = Math.max(0, targetTs - Date.now());
                const days = Math.floor(diff / 86400000);
                const hours = Math.floor((diff % 86400000) / 3600000);
                const mins = Math.floor((diff % 3600000) / 60000);
                const secs = Math.floor((diff % 60000) / 1000);
                if (dEl) dEl.textContent = String(days).padStart(2, '0');
                if (hEl) hEl.textContent = String(hours).padStart(2, '0');
                if (mEl) mEl.textContent = String(mins).padStart(2, '0');
                if (sEl) sEl.textContent = String(secs).padStart(2, '0');
            };
            tick();
            setInterval(tick, 1000);
        });
    }

    function initVehicleCascades() {
        document.querySelectorAll('[data-sg-vehicle-form]').forEach((form) => {
            const makeSel = form.querySelector('[data-v-make]');
            const modelSel = form.querySelector('[data-v-model]');
            const yearSel = form.querySelector('[data-v-year]');
            const engineSel = form.querySelector('[data-v-engine]');
            if (!makeSel || !modelSel) return;

            const baseUrl = form.dataset.baseUrl || '';

            const resetSelect = (sel, placeholder) => {
                if (!sel) return;
                sel.innerHTML = '';
                const opt = document.createElement('option');
                opt.value = '';
                opt.textContent = placeholder;
                sel.appendChild(opt);
            };

            const loadModels = (makeId, preselect) => {
                resetSelect(modelSel, modelSel.dataset.placeholder || 'Model');
                resetSelect(yearSel, yearSel?.dataset.placeholder || 'Year');
                resetSelect(engineSel, engineSel?.dataset.placeholder || 'Engine');
                if (!makeId) return;

                fetch(`${baseUrl}/vehicles/ajax/models/${makeId}`)
                    .then((r) => r.json())
                    .then((items) => {
                        items.forEach((item) => {
                            const o = document.createElement('option');
                            o.value = item.id;
                            o.textContent = item.name;
                            if (preselect && String(preselect) === String(item.id)) o.selected = true;
                            modelSel.appendChild(o);
                        });
                        if (preselect) loadYearsAndEngines(preselect, yearSel?.dataset.selected, engineSel?.dataset.selected);
                    })
                    .catch(() => {});
            };

            const loadYearsAndEngines = (modelId, preYear, preEngine) => {
                resetSelect(yearSel, yearSel?.dataset.placeholder || 'Year');
                resetSelect(engineSel, engineSel?.dataset.placeholder || 'Engine');
                if (!modelId) return;

                if (yearSel) {
                    fetch(`${baseUrl}/vehicles/ajax/years/${modelId}`)
                        .then((r) => r.json())
                        .then((items) => {
                            const years = new Set();
                            items.forEach((row) => {
                                const start = parseInt(row.year_start, 10);
                                const end = parseInt(row.year_end || row.year_start, 10);
                                for (let y = end; y >= start; y--) years.add(y);
                            });
                            Array.from(years).sort((a, b) => b - a).forEach((y) => {
                                const o = document.createElement('option');
                                o.value = y;
                                o.textContent = y;
                                if (preYear && String(preYear) === String(y)) o.selected = true;
                                yearSel.appendChild(o);
                            });
                        })
                        .catch(() => {});
                }

                if (engineSel) {
                    fetch(`${baseUrl}/vehicles/ajax/engines/${modelId}`)
                        .then((r) => r.json())
                        .then((items) => {
                            items.forEach((item) => {
                                const o = document.createElement('option');
                                o.value = item.id;
                                o.textContent = [item.name, item.capacity, item.fuel_type].filter(Boolean).join(' · ');
                                if (preEngine && String(preEngine) === String(item.id)) o.selected = true;
                                engineSel.appendChild(o);
                            });
                        })
                        .catch(() => {});
                }
            };

            makeSel.addEventListener('change', () => loadModels(makeSel.value, null));
            modelSel.addEventListener('change', () => loadYearsAndEngines(modelSel.value, null, null));

            if (makeSel.value) {
                loadModels(makeSel.value, modelSel.dataset.selected);
            }
        });
    }

    function initScrollReveals() {
        const nodes = document.querySelectorAll('[data-sg-reveal]');
        if (!nodes.length) return;
        if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            nodes.forEach((n) => n.classList.add('is-visible'));
            return;
        }
        const io = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        io.unobserve(entry.target);
                    }
                });
            },
            { rootMargin: '0px 0px -40px 0px', threshold: 0.05 }
        );
        nodes.forEach((n) => io.observe(n));
    }

    function initCopyButtons() {
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-sg-copy]');
            if (!btn) return;
            const text = btn.dataset.sgCopy;
            if (!text) return;
            navigator.clipboard?.writeText(text).then(() => {
                const orig = btn.innerHTML;
                btn.innerHTML = '<i class="las la-check"></i>';
                setTimeout(() => { btn.innerHTML = orig; }, 1200);
            });
        });
    }

    window.sgSwitchLanguage = function (locale) {
        const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';
        const base = document.querySelector('meta[name="app-url"]')?.content || '';
        fetch(`${base.replace(/\/$/, '')}/language`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': csrf,
                'X-Requested-With': 'XMLHttpRequest'
            },
            body: JSON.stringify({ locale: locale })
        })
            .then(() => window.location.reload())
            .catch(() => window.location.reload());
    };

    /* ======================================================================
       Dynamic ecomerceNext Cart Engine (Vanilla JS, live sync across cards,
       header badge, PDP, and Side Cart Drawer)
       ====================================================================== */
    const getBaseUrl = () => (document.querySelector('meta[name="app-url"]')?.content || '').replace(/\/$/, '');
    const getCsrf = () => document.querySelector('meta[name="csrf-token"]')?.content || '';

    const notify = (type, message, options) => {
        if (typeof window.sgToast === 'function') {
            window.sgToast(type, message, options);
        } else if (window.AIZ && AIZ.plugins && typeof AIZ.plugins.notify === 'function') {
            AIZ.plugins.notify(type, message, options);
        }
    };

    const bumpCartBadges = (count) => {
        document.querySelectorAll('.cart-count, [data-sg-cart-count], .side-cart__count').forEach((el) => {
            el.textContent = count;
            el.classList.remove('is-bumping');
            void el.offsetWidth;
            el.classList.add('is-bumping');
        });
    };

    const cardUpdateTimers = {};
    const sideCartTimers = {};

    const sgCart = {
        state: { cart_count: 0, total_qty: 0, subtotal_formatted: '', items: {} },

        applyState(cartState) {
            if (!cartState || typeof cartState !== 'object') return;
            this.state = cartState;
            const count = typeof cartState.cart_count === 'number' ? cartState.cart_count : 0;
            bumpCartBadges(count);

            const items = cartState.items || {};
            document.querySelectorAll('[data-sg-product-card]').forEach((card) => {
                const pid = String(card.dataset.productId || '');
                const minQty = Math.max(1, parseInt(card.dataset.minQty, 10) || 1);
                const maxQty = Math.max(minQty, parseInt(card.dataset.maxQty, 10) || 999);
                const entry = items[pid];

                const badgeQtyEl = card.querySelector('[data-sg-card-incart-qty]');
                const liveInput = card.querySelector('[data-sg-live-qty]');
                const liveDecBtn = card.querySelector('[data-sg-live-dec]');
                const liveIncBtn = card.querySelector('[data-sg-live-inc]');

                if (entry && entry.qty > 0) {
                    card.classList.add('is-in-cart');
                    card.dataset.cartId = String(entry.cart_id || '');
                    if (badgeQtyEl) badgeQtyEl.textContent = String(entry.qty);
                    if (liveInput) liveInput.value = String(entry.qty);
                    if (liveDecBtn) {
                        const atMin = entry.qty <= minQty;
                        liveDecBtn.innerHTML = `<i class="las ${atMin ? 'la-trash-alt' : 'la-minus'}"></i>`;
                    }
                    if (liveIncBtn) {
                        liveIncBtn.disabled = entry.qty >= maxQty;
                    }
                } else {
                    card.classList.remove('is-in-cart');
                    card.dataset.cartId = '';
                    if (badgeQtyEl) badgeQtyEl.textContent = '0';
                    const preInput = card.querySelector('[data-sg-pre-qty]');
                    const preDec = card.querySelector('[data-sg-pre-dec]');
                    const preInc = card.querySelector('[data-sg-pre-inc]');
                    if (preInput) preInput.value = String(minQty);
                    if (preDec) preDec.disabled = true;
                    if (preInc) preInc.disabled = maxQty <= minQty;
                }
            });
        },

        refreshState() {
            const base = getBaseUrl();
            return fetch(`${base}/cart/state`, {
                headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                cache: 'no-store'
            })
                .then((r) => (r.ok ? r.json() : null))
                .then((data) => {
                    if (data) this.applyState(data);
                    return data;
                })
                .catch(() => null);
        },

        optimisticCardQty(productId, nextQty) {
            const pid = String(productId);
            document.querySelectorAll(`[data-sg-product-card][data-product-id="${pid}"]`).forEach((card) => {
                const minQty = Math.max(1, parseInt(card.dataset.minQty, 10) || 1);
                const maxQty = Math.max(minQty, parseInt(card.dataset.maxQty, 10) || 999);
                const badgeQtyEl = card.querySelector('[data-sg-card-incart-qty]');
                const liveInput = card.querySelector('[data-sg-live-qty]');
                const liveDecBtn = card.querySelector('[data-sg-live-dec]');
                const liveIncBtn = card.querySelector('[data-sg-live-inc]');
                if (badgeQtyEl) badgeQtyEl.textContent = String(nextQty);
                if (liveInput) liveInput.value = String(nextQty);
                if (liveDecBtn) {
                    const atMin = nextQty <= minQty;
                    liveDecBtn.innerHTML = `<i class="las ${atMin ? 'la-trash-alt' : 'la-minus'}"></i>`;
                }
                if (liveIncBtn) liveIncBtn.disabled = nextQty >= maxQty;
            });
        },

        updateItemQty(cartId, productId, nextQty, immediate) {
            const minQty = (() => {
                const card = document.querySelector(`[data-sg-product-card][data-product-id="${productId}"]`);
                return card ? Math.max(1, parseInt(card.dataset.minQty, 10) || 1) : 1;
            })();
            const maxQty = (() => {
                const card = document.querySelector(`[data-sg-product-card][data-product-id="${productId}"]`);
                return card ? Math.max(minQty, parseInt(card.dataset.maxQty, 10) || 999) : 999;
            })();

            const parsed = parseInt(nextQty, 10);
            if (Number.isNaN(parsed) || parsed <= 0) {
                return this.removeItem(cartId);
            }
            const clamped = Math.min(maxQty, Math.max(minQty, parsed));
            this.optimisticCardQty(productId, clamped);

            const run = () => {
                fetch(`${getBaseUrl()}/cart/updateQuantity`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                        'Accept': 'application/json',
                        'X-CSRF-TOKEN': getCsrf(),
                        'X-Requested-With': 'XMLHttpRequest'
                    },
                    body: new URLSearchParams({ id: cartId, quantity: clamped }).toString()
                })
                    .then((r) => r.json())
                    .then((res) => {
                        if (res && res.cart_state) this.applyState(res.cart_state);
                        if (res && res.status === 0 && res.message) {
                            notify('warning', res.message);
                        }
                        if (document.getElementById('side-cart')?.classList.contains('is-open')) {
                            window.loadSideCart();
                        }
                    })
                    .catch(() => this.refreshState());
            };

            if (cardUpdateTimers[cartId]) clearTimeout(cardUpdateTimers[cartId]);
            if (immediate) {
                run();
            } else {
                cardUpdateTimers[cartId] = setTimeout(run, 260);
            }
        },

        removeItem(cartId) {
            if (!cartId) return;
            if (cardUpdateTimers[cartId]) clearTimeout(cardUpdateTimers[cartId]);
            fetch(`${getBaseUrl()}/cart/removeFromCart`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': getCsrf(),
                    'X-Requested-With': 'XMLHttpRequest'
                },
                body: new URLSearchParams({ id: cartId }).toString()
            })
                .then((r) => r.json())
                .then((res) => {
                    if (res && res.cart_state) {
                        this.applyState(res.cart_state);
                    } else {
                        this.refreshState();
                    }
                    notify('info', isRtl() ? 'تمت إزالة القطعة من السلة' : 'Removed item from cart');
                    if (document.getElementById('side-cart')?.classList.contains('is-open')) {
                        window.loadSideCart();
                    }
                })
                .catch(() => this.refreshState());
        }
    };

    window.sgCart = sgCart;

    /* Native Side Cart Drawer Controls (zero jQuery dependency) */
    window.loadSideCart = function (callback) {
        const body = document.getElementById('side-cart-body');
        if (!body) return;
        fetch(`${getBaseUrl()}/cart/side-cart`, {
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
            cache: 'no-store'
        })
            .then((r) => r.text())
            .then((html) => {
                body.innerHTML = html;
                const countEl = body.querySelector('#sc-count-data');
                if (countEl) {
                    const c = parseInt(countEl.dataset.count, 10);
                    if (!Number.isNaN(c)) {
                        document.querySelectorAll('.side-cart__count, .cart-count, [data-sg-cart-count]').forEach((el) => {
                            el.textContent = String(c);
                        });
                    }
                }
                if (typeof callback === 'function') callback();
            })
            .catch(() => {
                body.innerHTML = `<div class="sc-empty"><p class="sc-empty__text">${
                    isRtl() ? 'تعذر تحميل السلة. يرجى المحاولة مرة أخرى.' : 'Unable to load cart. Please try again.'
                }</p></div>`;
            });
    };

    window.openSideCart = function () {
        const aside = document.getElementById('side-cart');
        const overlay = document.getElementById('side-cart-overlay');
        if (!aside || !overlay) return;
        aside.classList.add('is-open');
        aside.setAttribute('aria-hidden', 'false');
        overlay.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        window.loadSideCart();
    };

    window.closeSideCart = function () {
        const aside = document.getElementById('side-cart');
        const overlay = document.getElementById('side-cart-overlay');
        if (aside) {
            aside.classList.remove('is-open');
            aside.setAttribute('aria-hidden', 'true');
        }
        if (overlay) overlay.classList.remove('is-open');
        document.body.style.overflow = '';
    };

    window.refreshSideCartIfOpen = function () {
        if (document.getElementById('side-cart')?.classList.contains('is-open')) {
            window.loadSideCart();
        }
    };

    window.sideCartQty = function (btn, id, qty) {
        const row = btn ? btn.closest('.sc-item, .sc-bundle') : null;
        if (!row) return;
        const isBundle = row.classList.contains('sc-bundle');
        const minQty = Math.max(1, parseInt(row.dataset.minQty, 10) || 1);
        const maxQty = Math.max(minQty, parseInt(row.dataset.maxQty, 10) || 999);
        const parsed = parseInt(qty, 10);

        if (!isBundle && (Number.isNaN(parsed) || parsed <= 0)) {
            window.sideCartRemove(id);
            return;
        }
        const targetQty = Math.min(maxQty, Math.max(minQty, parsed || minQty));

        // Optimistic row update
        const inputEl = row.querySelector('.sc-qty__input');
        const valEl = row.querySelector('.sc-qty__val');
        const decBtn = row.querySelector('.sc-qty__btn--dec') || row.querySelectorAll('.sc-qty__btn')[0];
        const incBtn = row.querySelector('.sc-qty__btn--inc') || row.querySelectorAll('.sc-qty__btn')[1];

        if (inputEl) inputEl.value = String(targetQty);
        if (valEl) valEl.textContent = String(targetQty);
        if (isBundle) {
            row.querySelectorAll('.sc-bundle__item-qty').forEach((el) => { el.textContent = '×' + targetQty; });
        }
        if (decBtn && !isBundle) {
            const atMin = targetQty <= minQty;
            decBtn.innerHTML = `<i class="las ${atMin ? 'la-trash-alt' : 'la-minus'}"></i>`;
            decBtn.setAttribute('onclick', atMin ? `sideCartRemove(${id})` : `sideCartQty(this, ${id}, ${targetQty - 1})`);
        }
        if (incBtn) {
            incBtn.disabled = targetQty >= maxQty;
            incBtn.setAttribute('onclick', `sideCartQty(this, ${id}, ${targetQty + 1})`);
        }

        if (row.dataset.productId) {
            sgCart.optimisticCardQty(row.dataset.productId, targetQty);
        }

        if (sideCartTimers[id]) clearTimeout(sideCartTimers[id]);
        sideCartTimers[id] = setTimeout(() => {
            fetch(`${getBaseUrl()}/cart/updateQuantity`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': getCsrf(),
                    'X-Requested-With': 'XMLHttpRequest'
                },
                body: new URLSearchParams({ id: id, quantity: targetQty }).toString()
            })
                .then((r) => r.json())
                .then((data) => {
                    if (!data) return;
                    if (data.cart_state) sgCart.applyState(data.cart_state);
                    if (data.removed) {
                        window.loadSideCart();
                        return;
                    }
                    if (data.lines) {
                        Object.entries(data.lines).forEach(([cid, formatted]) => {
                            const itemRow = document.querySelector(`#side-cart-body [data-cart-id="${cid}"]`);
                            const priceEl = itemRow?.querySelector('[data-sc-line-price], .sc-item__price, .sc-bundle__item-price');
                            if (priceEl) priceEl.textContent = formatted;
                        });
                    }
                    if (data.unit_prices) {
                        Object.entries(data.unit_prices).forEach(([cid, formatted]) => {
                            const itemRow = document.querySelector(`#side-cart-body [data-cart-id="${cid}"]`);
                            const unitEl = itemRow?.querySelector('[data-sc-unit-price]');
                            if (unitEl) unitEl.textContent = formatted;
                        });
                    }
                    if (data.side_subtotal !== undefined) {
                        const subEl = document.querySelector('#side-cart-body [data-sc-subtotal], #side-cart-body .sc-summary__row strong');
                        if (subEl) subEl.textContent = data.side_subtotal;
                    }
                    if (data.cart_state && typeof data.cart_state.total_qty === 'number') {
                        const pcsEl = document.querySelector('#side-cart-body [data-sc-total-pieces]');
                        if (pcsEl) pcsEl.textContent = String(data.cart_state.total_qty);
                    }
                    if (data.status === 0 && data.message) {
                        notify('warning', data.message);
                        window.loadSideCart();
                    }
                })
                .catch(() => window.loadSideCart());
        }, 240);
    };

    window.sideCartRemove = function (id) {
        const row = document.querySelector(`#side-cart-body [data-cart-id="${id}"]`);
        if (row) row.classList.add('is-removing');
        fetch(`${getBaseUrl()}/cart/removeFromCart`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': getCsrf(),
                'X-Requested-With': 'XMLHttpRequest'
            },
            body: new URLSearchParams({ id: id }).toString()
        })
            .then((r) => r.json())
            .then((data) => {
                if (data && data.cart_state) sgCart.applyState(data.cart_state);
                else sgCart.refreshState();
                window.loadSideCart();
            })
            .catch(() => window.loadSideCart());
    };

    window.sideCartRemoveGroup = function (groupKey) {
        fetch(`${getBaseUrl()}/cart/removeGroupProductFromCart`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': getCsrf(),
                'X-Requested-With': 'XMLHttpRequest'
            },
            body: new URLSearchParams({ group_key: groupKey }).toString()
        })
            .then((r) => r.json())
            .then(() => {
                sgCart.refreshState();
                window.loadSideCart();
            })
            .catch(() => window.loadSideCart());
    };

    window.sideCartClearAll = function () {
        const confirmMsg = isRtl() ? 'هل تريد إفراغ جميع القطع من السلة؟' : 'Remove all items from your cart?';
        if (!window.confirm(confirmMsg)) return;
        fetch(`${getBaseUrl()}/cart/clear`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': getCsrf(),
                'X-Requested-With': 'XMLHttpRequest'
            },
            body: ''
        })
            .then((r) => r.json())
            .then((data) => {
                if (data && data.cart_state) sgCart.applyState(data.cart_state);
                else sgCart.refreshState();
                window.loadSideCart();
                notify('info', isRtl() ? 'تم إفراغ السلة' : 'Cart cleared');
            })
            .catch(() => window.loadSideCart());
    };

    window.sgQuickAddToCart = function (productId, qty, btnEl, opts) {
        const options = opts || {};
        const quantity = Math.max(1, parseInt(qty, 10) || 1);
        const origHtml = btnEl ? btnEl.innerHTML : '';
        if (btnEl) {
            btnEl.disabled = true;
            btnEl.innerHTML = '<i class="las la-spinner la-spin"></i>';
        }
        return fetch(`${getBaseUrl()}/cart/addtocart`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': getCsrf(),
                'X-Requested-With': 'XMLHttpRequest'
            },
            body: new URLSearchParams({ id: productId, quantity: quantity }).toString()
        })
            .then((r) => r.json())
            .then((res) => {
                if (res && res.cart_state) {
                    sgCart.applyState(res.cart_state);
                } else if (res && typeof res.cart_count !== 'undefined') {
                    bumpCartBadges(res.cart_count);
                }

                if (res && res.status === 1) {
                    const partName = options.productName || res.product_data?.name || '';
                    const addedLabel = btnEl?.dataset.addedMsg || (isRtl() ? 'تمت الإضافة إلى السلة' : 'Added to cart');
                    const viewCartLabel = btnEl?.dataset.viewCartLabel || (isRtl() ? 'عرض السلة' : 'View Cart');

                    notify('success', `${addedLabel} (×${quantity})`, {
                        subtext: partName,
                        actionLabel: viewCartLabel,
                        onAction: () => window.openSideCart(),
                        duration: 4000
                    });

                    if (options.openDrawer === true) {
                        window.openSideCart();
                    } else if (document.getElementById('side-cart')?.classList.contains('is-open')) {
                        window.loadSideCart();
                    }
                } else if (res && res.modal_view && window.jQuery) {
                    jQuery('#addToCart-modal-body').html(res.modal_view);
                    jQuery('#addToCart').modal('show');
                } else {
                    notify('warning', isRtl() ? 'تعذر إضافة الكمية المطلوبة' : 'Unable to add requested quantity');
                }
                return res;
            })
            .catch(() => {
                notify('danger', isRtl() ? 'حدث خطأ أثناء الإضافة إلى السلة' : 'Error adding item to cart');
            })
            .finally(() => {
                if (btnEl) {
                    btnEl.disabled = false;
                    btnEl.innerHTML = origHtml;
                }
            });
    };

    function initProductCardCartControls() {
        document.addEventListener('click', (e) => {
            const card = e.target.closest('[data-sg-product-card]');
            if (!card) return;

            const productId = parseInt(card.dataset.productId, 10);
            const minQty = Math.max(1, parseInt(card.dataset.minQty, 10) || 1);
            const maxQty = Math.max(minQty, parseInt(card.dataset.maxQty, 10) || 999);

            // Pre-add stepper: minus
            const preDec = e.target.closest('[data-sg-pre-dec]');
            if (preDec) {
                const input = card.querySelector('[data-sg-pre-qty]');
                const inc = card.querySelector('[data-sg-pre-inc]');
                const next = Math.max(minQty, (parseInt(input.value, 10) || minQty) - 1);
                input.value = String(next);
                preDec.disabled = next <= minQty;
                if (inc) inc.disabled = next >= maxQty;
                return;
            }

            // Pre-add stepper: plus
            const preInc = e.target.closest('[data-sg-pre-inc]');
            if (preInc) {
                const input = card.querySelector('[data-sg-pre-qty]');
                const dec = card.querySelector('[data-sg-pre-dec]');
                const next = Math.min(maxQty, (parseInt(input.value, 10) || minQty) + 1);
                input.value = String(next);
                if (dec) dec.disabled = next <= minQty;
                preInc.disabled = next >= maxQty;
                return;
            }

            // Add to Cart button
            const addBtn = e.target.closest('[data-sg-add-btn]');
            if (addBtn) {
                const input = card.querySelector('[data-sg-pre-qty]');
                const rawQty = input ? (parseInt(input.value, 10) || minQty) : minQty;
                const qty = Math.min(maxQty, Math.max(minQty, rawQty));
                window.sgQuickAddToCart(productId, qty, addBtn, {
                    productName: card.dataset.productName || '',
                    openDrawer: true
                });
                return;
            }

            // Live In-Cart stepper: minus / remove
            const liveDec = e.target.closest('[data-sg-live-dec]');
            if (liveDec) {
                const cartId = parseInt(card.dataset.cartId, 10);
                const input = card.querySelector('[data-sg-live-qty]');
                const current = parseInt(input?.value, 10) || minQty;
                if (!cartId) {
                    sgCart.refreshState();
                    return;
                }
                if (current <= minQty) {
                    sgCart.removeItem(cartId);
                } else {
                    sgCart.updateItemQty(cartId, productId, current - 1, false);
                }
                return;
            }

            // Live In-Cart stepper: plus
            const liveInc = e.target.closest('[data-sg-live-inc]');
            if (liveInc) {
                const cartId = parseInt(card.dataset.cartId, 10);
                const input = card.querySelector('[data-sg-live-qty]');
                const current = parseInt(input?.value, 10) || minQty;
                if (!cartId) {
                    sgCart.refreshState();
                    return;
                }
                if (current >= maxQty) {
                    notify('warning', (isRtl() ? 'الحد الأقصى المتوفر في المخزون: ' : 'Maximum available stock: ') + maxQty);
                    return;
                }
                sgCart.updateItemQty(cartId, productId, current + 1, false);
            }
        });

        // Clamp pre-add input & commit live in-cart input edits
        document.addEventListener('change', (e) => {
            const preInput = e.target.closest('[data-sg-pre-qty]');
            if (preInput) {
                const card = preInput.closest('[data-sg-product-card]');
                const minQty = Math.max(1, parseInt(card.dataset.minQty, 10) || 1);
                const maxQty = Math.max(minQty, parseInt(card.dataset.maxQty, 10) || 999);
                const clamped = Math.min(maxQty, Math.max(minQty, parseInt(preInput.value, 10) || minQty));
                preInput.value = String(clamped);
                const dec = card.querySelector('[data-sg-pre-dec]');
                const inc = card.querySelector('[data-sg-pre-inc]');
                if (dec) dec.disabled = clamped <= minQty;
                if (inc) inc.disabled = clamped >= maxQty;
                return;
            }

            const liveInput = e.target.closest('[data-sg-live-qty]');
            if (liveInput) {
                const card = liveInput.closest('[data-sg-product-card]');
                const cartId = parseInt(card.dataset.cartId, 10);
                const productId = parseInt(card.dataset.productId, 10);
                if (cartId) {
                    sgCart.updateItemQty(cartId, productId, liveInput.value, true);
                }
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                window.closeSideCart();
            }
        });

        // Keep UI fresh on back/forward navigation
        window.addEventListener('pageshow', (e) => {
            if (e.persisted) sgCart.refreshState();
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        initStickyHeader();
        initTopbar();
        initHeroSlider();
        initMobileDrawer();
        initMegaMenu();
        initLiveSearch();
        initCarousels();
        initCountdowns();
        initVehicleCascades();
        initScrollReveals();
        initCopyButtons();
        initProductCardCartControls();
    });
})();
