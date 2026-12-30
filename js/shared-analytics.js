/**
 * Carga modular de Google Analytics 4 (GA4) para las 8 tiendas del ecosistema VECTEC / Via MX.
 * Permanece inactivo (sin peticiones vacias) hasta asignar el ID real G-XXXXXXXXXX en VECTEC_GA_ID.
 */
(function () {
    "use strict";

    var GA_MEASUREMENT_ID = (typeof window.VECTEC_GA_ID === "string" && /^G-[A-Z0-9]{6,}$/i.test(window.VECTEC_GA_ID.trim()))
        ? window.VECTEC_GA_ID.trim()
        : "";

    window.VECTEC_GA_ID = GA_MEASUREMENT_ID;

    window.trackVectecEvent = function (eventName, params) {
        if (!GA_MEASUREMENT_ID || typeof window.gtag !== "function") return;
        try {
            window.gtag("event", String(eventName || "custom_event"), params || {});
        } catch (e) {}
    };

    if (!GA_MEASUREMENT_ID) {
        return;
    }

    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
        window.dataLayer.push(arguments);
    };

    window.gtag("js", new Date());
    window.gtag("config", GA_MEASUREMENT_ID, {
        anonymize_ip: true,
        currency: "MXN",
        page_location: window.location.href,
        page_title: document.title
    });

    if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
        var s = document.createElement("script");
        s.async = true;
        s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA_MEASUREMENT_ID);
        document.head.appendChild(s);
    }
})();
