/**
 * JMS Car Service — Interactive UI & Booking Controller
 * Palavakkam, Chennai
 */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. Sticky Header Scroll State
     ------------------------------------------------------------------------ */
  const header = document.querySelector('.site-header');
  if (header) {
    const onScroll = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 18);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ------------------------------------------------------------------------
     2. Mobile Navigation Drawer
     ------------------------------------------------------------------------ */
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const mobileDrawer = document.querySelector('[data-mobile-drawer]');
  const drawerClosers = document.querySelectorAll('[data-drawer-close]');

  const setDrawerState = (open) => {
    if (!mobileDrawer || !menuToggle) return;
    mobileDrawer.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('no-scroll', open);
  };

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', () => {
      const isOpen = mobileDrawer.classList.contains('is-open');
      setDrawerState(!isOpen);
    });

    drawerClosers.forEach((el) => {
      el.addEventListener('click', () => setDrawerState(false));
    });

    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setDrawerState(false));
    });
  }

  /* ------------------------------------------------------------------------
     3. Global "Book a Service" Modal
     ------------------------------------------------------------------------ */
  const bookingModal = document.getElementById('bookingModal');
  const bookingTriggers = document.querySelectorAll('[data-open-booking]');
  const modalClosers = document.querySelectorAll('[data-close-booking]');
  const modalServiceSelect = document.getElementById('modalService');
  const modalDateInput = document.getElementById('modalDate');

  // Set minimum bookable date to today
  const todayISO = new Date().toISOString().split('T')[0];
  document.querySelectorAll('input[type="date"]').forEach((input) => {
    input.setAttribute('min', todayISO);
  });

  const openBookingModal = (preselectedService) => {
    if (!bookingModal) return;
    setDrawerState(false);

    if (preselectedService && modalServiceSelect) {
      const match = Array.from(modalServiceSelect.options).find(
        (opt) => opt.value.toLowerCase() === preselectedService.toLowerCase()
      );
      if (match) {
        modalServiceSelect.value = match.value;
      }
    }

    bookingModal.classList.add('is-open');
    bookingModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');

    const firstInput = bookingModal.querySelector('input, select');
    if (firstInput) {
      setTimeout(() => firstInput.focus(), 120);
    }
  };

  const closeBookingModal = () => {
    if (!bookingModal) return;
    bookingModal.classList.remove('is-open');
    bookingModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
  };

  bookingTriggers.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const service = btn.getAttribute('data-service') || '';
      openBookingModal(service);
    });
  });

  modalClosers.forEach((btn) => {
    btn.addEventListener('click', closeBookingModal);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeBookingModal();
      setDrawerState(false);
    }
  });

  /* ------------------------------------------------------------------------
     4. Booking & Contact Form Validation + Direct WhatsApp Redirect
     ------------------------------------------------------------------------ */
  const WHATSAPP_NUMBER = '919962789359';

  const handleServiceForm = (form, sourceLabel) => {
    if (!form) return;
    const feedback = form.querySelector('.form-feedback');

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!feedback) return;

      const name = (form.querySelector('[name="name"]')?.value || '').trim();
      const phone = (form.querySelector('[name="phone"]')?.value || '').trim();
      const email = (form.querySelector('[name="email"]')?.value || '').trim();
      const service = (form.querySelector('[name="service"]')?.value || '').trim();
      const vehicle = (form.querySelector('[name="vehicle"]')?.value || '').trim();
      const date = (form.querySelector('[name="date"]')?.value || '').trim();
      const notes = (form.querySelector('[name="notes"]')?.value || '').trim();

      const digitsOnly = phone.replace(/\D/g, '');
      if (!name || digitsOnly.length < 10 || !service) {
        feedback.className = 'form-feedback is-error';
        feedback.innerHTML =
          '<div><strong>Please check your details.</strong> Enter your full name, a valid 10-digit mobile number, and choose a service.</div>';
        return;
      }

      const bookingRef = 'JMS-' + Math.floor(1000 + Math.random() * 9000);

      // Build formatted WhatsApp enquiry message with all submitted details
      const messageLines = [
        '*New Car Service Enquiry — JMS Car Service*',
        `Ref: ${bookingRef}`,
        '',
        `Name: ${name}`,
        `Mobile: ${phone}`,
        email ? `Email: ${email}` : null,
        vehicle ? `Car Make & Model: ${vehicle}` : null,
        `Service Needed: ${service}`,
        date ? `Preferred Date: ${date}` : null,
        notes ? `Message: ${notes}` : null,
        `Source: ${sourceLabel}`
      ].filter((line) => line !== null);

      const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(messageLines.join('\n'))}`;

      // Open WhatsApp synchronously inside user gesture so browsers never block it
      const opened = window.open(waUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        window.location.href = waUrl;
      }

      // Optional non-blocking server log backup (ignored safely on static hosting)
      if (window.location.protocol.startsWith('http')) {
        fetch('/api/enquiry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookingRef,
            name,
            phone,
            email,
            vehicle,
            service,
            date,
            notes,
            source: sourceLabel
          }),
          keepalive: true
        }).catch(() => {});
      }

      const vehicleSummary = vehicle ? ` for your <strong>${escapeHTML(vehicle)}</strong>` : '';
      const dateSummary = date ? ` on <strong>${escapeHTML(date)}</strong>` : '';

      feedback.className = 'form-feedback is-success';
      feedback.innerHTML = `
        <div>
          <strong>Opening WhatsApp (Ref: ${escapeHTML(bookingRef)})</strong><br>
          Thank you, ${escapeHTML(name)}. Your enquiry for <strong>${escapeHTML(service)}</strong>${vehicleSummary}${dateSummary} is ready to send to <strong>+91 99627 89359</strong> on WhatsApp.
          <a href="${waUrl}" target="_blank" rel="noopener noreferrer" style="color: var(--teal); font-weight: 600; text-decoration: underline; margin-left: 4px;">Click here if WhatsApp didn't open</a>.
        </div>
      `;

      form.reset();
      if (modalDateInput) modalDateInput.setAttribute('min', todayISO);
    });
  };

  function escapeHTML(str) {
    return str.replace(/[&<>"']/g, (char) => {
      const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      };
      return map[char];
    });
  }

  handleServiceForm(document.getElementById('modalBookingForm'), 'Book a Service Popup');
  handleServiceForm(document.getElementById('contactBookingForm'), 'Contact Us Enquiry Form');

  /* ------------------------------------------------------------------------
     5. FAQ Accordion (Services Page)
     ------------------------------------------------------------------------ */
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach((item) => {
    const trigger = item.querySelector('.faq-item__trigger');
    const panel = item.querySelector('.faq-item__panel');
    if (!trigger || !panel) return;

    trigger.addEventListener('click', () => {
      const isOpen = item.classList.contains('is-open');

      faqItems.forEach((other) => {
        if (other !== item) {
          other.classList.remove('is-open');
          const otherPanel = other.querySelector('.faq-item__panel');
          const otherTrigger = other.querySelector('.faq-item__trigger');
          if (otherPanel) otherPanel.style.maxHeight = null;
          if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
        }
      });

      item.classList.toggle('is-open', !isOpen);
      trigger.setAttribute('aria-expanded', String(!isOpen));
      panel.style.maxHeight = !isOpen ? panel.scrollHeight + 'px' : null;
    });
  });

  /* ------------------------------------------------------------------------
     6. Services Jumpbar Active Tracking
     ------------------------------------------------------------------------ */
  const jumpLinks = document.querySelectorAll('.jump-pill');
  const serviceSections = document.querySelectorAll('.service-detail[id]');

  if (jumpLinks.length && serviceSections.length && 'IntersectionObserver' in window) {
    const spyObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            jumpLinks.forEach((pill) => {
              pill.classList.toggle('active', pill.getAttribute('href') === `#${id}`);
            });
          }
        });
      },
      { rootMargin: '-32% 0px -55% 0px', threshold: 0.05 }
    );

    serviceSections.forEach((section) => spyObserver.observe(section));
  }

  /* ------------------------------------------------------------------------
     7. Smooth Scroll Reveal
     ------------------------------------------------------------------------ */
  const revealEls = document.querySelectorAll('.reveal');
  if (revealEls.length) {
    if ('IntersectionObserver' in window) {
      const revealObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
      );
      revealEls.forEach((el) => revealObserver.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }
  }
  /* ------------------------------------------------------------------------
     8. Reusable Infinite Horizontal Auto-Scroll Carousels (Reviews & Gallery)
     ------------------------------------------------------------------------ */
  function initInfiniteAutoScroller({ trackSel, prevSel, nextSel, cardSel, speedPxPerSec = 48, copies = 2 }) {
    const track = document.querySelector(trackSel);
    if (!track) return;

    const prevBtn = prevSel ? document.querySelector(prevSel) : null;
    const nextBtn = nextSel ? document.querySelector(nextSel) : null;

    // Duplicate items for seamless infinite looping across full-screen widths
    const originalItems = Array.from(track.children);
    for (let c = 1; c < copies; c++) {
      originalItems.forEach((item) => {
        const clone = item.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        track.appendChild(clone);
      });
    }

    const getScrollStep = () => {
      const card = track.querySelector(cardSel);
      return card ? card.offsetWidth + 24 : 360;
    };

    const getLoopWidth = () => track.scrollWidth / copies;

    let isPaused = false;
    let isDown = false;
    let startX = 0;
    let startScrollLeft = 0;
    let resumeTimer = null;

    const pauseTemporarily = (ms = 2400) => {
      isPaused = true;
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        isPaused = false;
      }, ms);
    };

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        pauseTemporarily();
        const half = getLoopWidth();
        if (track.scrollLeft <= 10) {
          track.scrollLeft += half;
        }
        track.scrollBy({ left: -getScrollStep(), behavior: 'smooth' });
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        pauseTemporarily();
        const half = getLoopWidth();
        if (track.scrollLeft >= half - 10) {
          track.scrollLeft -= half;
        }
        track.scrollBy({ left: getScrollStep(), behavior: 'smooth' });
      });
    }

    track.addEventListener('mouseenter', () => {
      clearTimeout(resumeTimer);
      isPaused = true;
    });

    track.addEventListener('mouseleave', () => {
      isDown = false;
      track.classList.remove('is-dragging');
      isPaused = false;
    });

    track.addEventListener('touchstart', () => {
      clearTimeout(resumeTimer);
      isPaused = true;
    }, { passive: true });

    track.addEventListener('touchend', () => {
      pauseTemporarily(2000);
    }, { passive: true });

    track.addEventListener('mousedown', (e) => {
      isDown = true;
      isPaused = true;
      clearTimeout(resumeTimer);
      track.classList.add('is-dragging');
      startX = e.pageX - track.offsetLeft;
      startScrollLeft = track.scrollLeft;
    });

    window.addEventListener('mouseup', () => {
      if (!isDown) return;
      isDown = false;
      track.classList.remove('is-dragging');
      pauseTemporarily(1500);
    });

    track.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - track.offsetLeft;
      track.scrollLeft = startScrollLeft - (x - startX) * 1.25;
    });

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) {
      let lastTs = null;
      let fractional = 0;

      const tick = (ts) => {
        if (lastTs === null) lastTs = ts;
        const dt = Math.min((ts - lastTs) / 1000, 0.1);
        lastTs = ts;

        if (!isPaused && !isDown) {
          fractional += speedPxPerSec * dt;
          if (fractional >= 1) {
            const move = Math.floor(fractional);
            fractional -= move;
            track.scrollLeft += move;
            const half = getLoopWidth();
            if (half > 0 && track.scrollLeft >= half) {
              track.scrollLeft -= half;
            }
          }
        }
        requestAnimationFrame(tick);
      };

      requestAnimationFrame(tick);
    }
  }

  initInfiniteAutoScroller({
    trackSel: '[data-reviews-track]',
    prevSel: '[data-reviews-prev]',
    nextSel: '[data-reviews-next]',
    cardSel: '.testimonial-card',
    speedPxPerSec: 48
  });

  initInfiniteAutoScroller({
    trackSel: '[data-gallery-track]',
    prevSel: null,
    nextSel: null,
    cardSel: '.gallery-card',
    speedPxPerSec: 52,
    copies: 3
  });

  /* ------------------------------------------------------------------------
     9. Prevent Mobile Browser "Touch to Search" Google Redirects on Plain Text
     ------------------------------------------------------------------------ */
  const isTouchOrMobile = () =>
    window.matchMedia('(hover: none) and (pointer: coarse)').matches || window.innerWidth <= 920;

  const INTERACTIVE_SELECTOR =
    'a, button, input, select, textarea, label, option, summary, iframe, [role="button"], [data-open-booking], [data-faq-trigger], .ignition-root, .ign-key, .ign-horn, .ign-btn';

  document.addEventListener('click', (e) => {
    if (!isTouchOrMobile()) return;
    if (e.target && e.target.closest && e.target.closest(INTERACTIVE_SELECTOR)) return;

    // Suppress Chromium Android Contextual Search ("Touch to Search") on plain text taps
    e.preventDefault();
    const sel = window.getSelection ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0) {
      sel.removeAllRanges();
    }
  });
})();
