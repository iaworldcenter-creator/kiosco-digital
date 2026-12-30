/**
 * Carga y seguimiento de eventos Google Analytics 4 (GA4) para las 8 tiendas VECTEC / Via MX.
 * ID de medicion: G-HVS6VE9FNG
 */
(function () {
    "use strict";

    var DEFAULT_GA_ID = "G-HVS6VE9FNG";
    var GA_MEASUREMENT_ID = (typeof window.VECTEC_GA_ID === "string" && /^G-[A-Z0-9]{6,}$/i.test(window.VECTEC_GA_ID.trim()))
        ? window.VECTEC_GA_ID.trim()
        : DEFAULT_GA_ID;

    window.VECTEC_GA_ID = GA_MEASUREMENT_ID;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
        window.dataLayer.push(arguments);
    };

    if (!window.__vectecGaConfigured) {
        window.__vectecGaConfigured = true;
        window.gtag("js", new Date());
        window.gtag("config", GA_MEASUREMENT_ID, {
            anonymize_ip: true,
            currency: "MXN",
            page_location: window.location.href,
            page_title: document.title
        });
    }

    if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
        var s = document.createElement("script");
        s.async = true;
        s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA_MEASUREMENT_ID);
        document.head.appendChild(s);
    }

    window.trackVectecEvent = function (eventName, params) {
        if (typeof window.gtag !== "function") return;
        try {
            window.gtag("event", String(eventName || "custom_event"), params || {});
        } catch (e) {}
    };

    // Seguimiento automatico de intencion de compra y checkout en las 8 tiendas
    if (/\/checkout\.html$/i.test(window.location.pathname || "")) {
        try {
            var raw = localStorage.getItem("ecosystem_global_cart") || localStorage.getItem("cart_items");
            var cart = raw ? JSON.parse(raw) : [];
            if (Array.isArray(cart) && cart.length > 0) {
                var total = cart.reduce(function (acc, it) {
                    return acc + ((parseFloat(it.precio) || 0) * (parseInt(it.quantity, 10) || 1));
                }, 0);
                window.trackVectecEvent("begin_checkout", {
                    currency: "MXN",
                    value: Math.round(total * 100) / 100,
                    items: cart.slice(0, 20).map(function (it) {
                        return {
                            item_id: String(it.sku || ""),
                            item_name: String(it.nombre || it.sku || ""),
                            price: parseFloat(it.precio) || 0,
                            quantity: parseInt(it.quantity, 10) || 1
                        };
                    })
                });
            }
        } catch (e) {}
    }

    document.addEventListener("click", function (ev) {
        var el = ev.target && ev.target.closest ? ev.target.closest("button, a") : null;
        if (!el) return;
        var text = (el.innerText || "").toLowerCase();
        var id = (el.id || "").toLowerCase();
        if (text.indexOf("mercado pago") !== -1 || id.indexOf("pay") !== -1 || text.indexOf("pagar") !== -1) {
            window.trackVectecEvent("add_payment_info", { payment_type: "Mercado Pago", currency: "MXN" });
        } else if (text.indexOf("whatsapp") !== -1 || (el.href && el.href.indexOf("wa.me") !== -1)) {
            window.trackVectecEvent("generate_lead", { method: "WhatsApp" });
        } else if (text.indexOf("carrito") !== -1 || text.indexOf("agregar") !== -1) {
            window.trackVectecEvent("add_to_cart_click", { currency: "MXN" });
        }
    });
})();
