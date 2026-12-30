/**
 * Herramientas Reales WebMCP (navigator.modelContext) y API de Agentes IA para el Ecosistema VECTEC / Via MX.
 * Conecta busqueda real del catalogo, consulta de ficha, agregado al carrito y lectura de checkout en MXN.
 */
(function () {
    "use strict";

    var cachedCatalogPromise = null;

    function normText(s) {
        return String(s || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
    }

    function getBasePrefix() {
        var p = window.location.pathname || "/";
        if (/\/(almacenamiento-ssd|gabinetes|impresoras|laptops|memorias-ram|monitores|procesadores|punto-de-venta|tarjetas-de-video|tarjetas-madre)\//i.test(p)) {
            return "../";
        }
        return "";
    }

    function getCatalogItemShape(raw) {
        if (!raw) return null;
        var sku = String(raw.sku || raw.s || raw.id || "").trim();
        if (!sku) return null;
        var name = String(raw.nombre || raw.n || raw.title || sku).trim();
        var price = parseFloat(raw.precio != null ? raw.precio : (raw.p != null ? raw.p : raw.y));
        if (!isFinite(price) || price <= 0) price = 0;
        var stock = parseInt(raw.stk != null ? raw.stk : (raw.existencias != null ? raw.existencias : 5), 10);
        if (isNaN(stock)) stock = 0;
        var img = String(raw.img || raw.imagen || (Array.isArray(raw.k) && raw.k[0]) || "").trim();
        if (img && !/^https?:\/\//i.test(img)) {
            img = new URL(getBasePrefix() + img.replace(/^\//, ""), window.location.href).href;
        }
        var desc = String(raw.desc || raw.d || raw.descripcion || "").trim();
        var brand = String(raw.marca || raw.m || "VECTEC").trim();
        var prodUrl = new URL(getBasePrefix() + "producto.html?sku=" + encodeURIComponent(sku), window.location.href).href;
        return {
            sku: sku,
            nombre: name,
            marca: brand,
            precio_mxn: Math.round(price * 100) / 100,
            moneda: "MXN",
            stock: stock,
            disponible: stock > 0 && raw.a !== 1,
            descripcion: desc.slice(0, 360),
            imagen: img,
            url: prodUrl
        };
    }

    function gatherLocalItems() {
        var collected = [];
        var seen = Object.create(null);

        function pushList(list) {
            if (!Array.isArray(list)) return;
            for (var i = 0; i < list.length; i++) {
                var item = getCatalogItemShape(list[i]);
                if (item && !seen[item.sku]) {
                    seen[item.sku] = true;
                    collected.push(item);
                }
            }
        }

        if (typeof boutiqueProducts !== "undefined") pushList(boutiqueProducts);
        if (typeof defaultAparador200 !== "undefined") pushList(defaultAparador200);
        if (typeof productCatalog !== "undefined") pushList(productCatalog);
        if (typeof masterItems !== "undefined") pushList(masterItems);
        if (Array.isArray(window.boutiqueProducts)) pushList(window.boutiqueProducts);
        if (Array.isArray(window.FULL_CATALOG)) pushList(window.FULL_CATALOG);
        if (window.CT_SHOWCASE_SLICES && typeof window.CT_SHOWCASE_SLICES === "object") {
            Object.keys(window.CT_SHOWCASE_SLICES).forEach(function (k) {
                pushList(window.CT_SHOWCASE_SLICES[k]);
            });
        }
        return collected;
    }

    async function loadCatalogItems() {
        var local = gatherLocalItems();
        if (local.length >= 150) {
            return local;
        }
        if (!cachedCatalogPromise) {
            var prefix = getBasePrefix();
            var candidates = [
                prefix + "data/catalogo_maestro_compact.json",
                "https://iaworldcenter-creator.github.io/vectec/data/catalogo_maestro_compact.json"
            ];
            cachedCatalogPromise = (async function () {
                for (var i = 0; i < candidates.length; i++) {
                    try {
                        var resp = await fetch(candidates[i], { cache: "force-cache" });
                        if (resp.ok) {
                            var data = await resp.json();
                            if (Array.isArray(data) && data.length > 0) {
                                return data.map(getCatalogItemShape).filter(Boolean);
                            }
                        }
                    } catch (e) {}
                }
                return local;
            })();
        }
        var remote = await cachedCatalogPromise;
        if (local.length === 0) return remote;
        var merged = local.slice();
        var seen = Object.create(null);
        merged.forEach(function (it) { seen[it.sku] = true; });
        remote.forEach(function (it) {
            if (!seen[it.sku]) {
                seen[it.sku] = true;
                merged.push(it);
            }
        });
        return merged;
    }

    function readCart() {
        try {
            var raw = localStorage.getItem("ecosystem_global_cart") || localStorage.getItem("cart_items");
            if (raw) {
                var parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {}
        return [];
    }

    function writeCart(cart) {
        var payload = JSON.stringify(cart);
        localStorage.setItem("ecosystem_global_cart", payload);
        localStorage.setItem("cart_items", payload);
        try { window.dispatchEvent(new Event("storage")); } catch (e) {}
        if (typeof window.syncCartState === "function") { try { window.syncCartState(); } catch (e) {} }
        if (typeof window.syncBoutiqueCart === "function") { try { window.syncBoutiqueCart(); } catch (e) {} }
        if (typeof window.updateCartUI === "function") { try { window.updateCartUI(); } catch (e) {} }
        if (typeof window.renderFloatingCart === "function") { try { window.renderFloatingCart(); } catch (e) {} }
    }

    async function toolSearchCatalog(args) {
        var query = String((args && args.query) || "").trim();
        var limit = Math.min(Math.max(parseInt(args && args.limit, 10) || 10, 1), 30);
        if (!query) {
            return { ok: false, error: "Debes indicar 'query' para buscar en el catalogo." };
        }
        var items = await loadCatalogItems();
        var tokens = normText(query).split(/\s+/).filter(Boolean);
        var scored = [];
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (!it.disponible || it.precio_mxn <= 0) continue;
            var hay = normText(it.sku + " " + it.nombre + " " + it.marca + " " + it.descripcion);
            var matchedAll = true;
            for (var t = 0; t < tokens.length; t++) {
                if (hay.indexOf(tokens[t]) === -1) {
                    matchedAll = false;
                    break;
                }
            }
            if (matchedAll) {
                var score = normText(it.sku) === normText(query) ? 100 : (normText(it.nombre).indexOf(tokens[0]) !== -1 ? 10 : 1);
                scored.push({ score: score, item: it });
            }
        }
        scored.sort(function (a, b) { return b.score - a.score; });
        var results = scored.slice(0, limit).map(function (entry) { return entry.item; });
        return {
            ok: true,
            query: query,
            total_encontrados: scored.length,
            mostrados: results.length,
            moneda: "MXN",
            aviso_precios: "Precios en MXN sujetos a cambio sin previo aviso por fluctuacion cambiaria del dolar y disponibilidad.",
            resultados: results
        };
    }

    async function toolGetProductDetails(args) {
        var rawSku = String((args && args.sku) || "").trim();
        if (!rawSku) return { ok: false, error: "Debes indicar el SKU del producto." };
        var normSku = rawSku.toUpperCase();
        var items = await loadCatalogItems();
        var match = null;
        for (var i = 0; i < items.length; i++) {
            var s = items[i].sku.toUpperCase();
            if (s === normSku || s === "A-" + normSku || s === "B-" + normSku || s.replace(/^[AB]-/, "") === normSku) {
                match = items[i];
                break;
            }
        }
        if (!match) {
            return { ok: false, error: "Producto no encontrado en catalogo activo: " + rawSku };
        }
        return { ok: true, producto: match };
    }

    async function toolAddToCart(args) {
        var rawSku = String((args && args.sku) || "").trim();
        var qty = Math.max(parseInt(args && args.quantity, 10) || 1, 1);
        var details = await toolGetProductDetails({ sku: rawSku });
        if (!details.ok) return details;
        var prod = details.producto;
        var cart = readCart();
        var existing = null;
        for (var i = 0; i < cart.length; i++) {
            if (String(cart[i].sku || "").toUpperCase() === prod.sku.toUpperCase()) {
                existing = cart[i];
                break;
            }
        }
        if (existing) {
            existing.quantity = (parseInt(existing.quantity, 10) || 1) + qty;
        } else {
            cart.push({
                sku: prod.sku,
                nombre: prod.nombre,
                precio: prod.precio_mxn,
                imagen: prod.imagen,
                img: prod.imagen,
                quantity: qty
            });
        }
        writeCart(cart);
        if (typeof window.trackVectecEvent === "function") {
            window.trackVectecEvent("add_to_cart", { currency: "MXN", value: prod.precio_mxn * qty, items: [{ item_id: prod.sku, item_name: prod.nombre, quantity: qty, price: prod.precio_mxn }] });
        }
        return await toolGetCartAndCheckout();
    }

    async function toolGetCartAndCheckout() {
        var cart = readCart();
        var count = 0;
        var subtotal = 0;
        for (var i = 0; i < cart.length; i++) {
            var q = parseInt(cart[i].quantity, 10) || 1;
            var p = parseFloat(cart[i].precio) || 0;
            count += q;
            subtotal += q * p;
        }
        var checkoutUrl = new URL(getBasePrefix() + "checkout.html", window.location.href).href;
        return {
            ok: true,
            total_articulos: count,
            subtotal_mxn: Math.round(subtotal * 100) / 100,
            moneda: "MXN",
            checkout_url: checkoutUrl,
            articulos: cart
        };
    }

    window.VECTEC_AGENT_TOOLS = {
        search_catalog: toolSearchCatalog,
        get_product_details: toolGetProductDetails,
        add_to_cart: toolAddToCart,
        get_cart_and_checkout: toolGetCartAndCheckout
    };

    var toolDefs = [
        {
            name: "search_catalog",
            description: "Busca productos reales disponibles en el catalogo con precio en MXN y stock.",
            inputSchema: {
                type: "object",
                properties: {
                    query: { type: "string", description: "Termino de busqueda, marca o SKU (ej. 'RTX 4060', 'Kingston', 'CPUINT4520')" },
                    limit: { type: "number", description: "Maximo de resultados a devolver (1 a 30, defecto 10)" }
                },
                required: ["query"]
            },
            execute: toolSearchCatalog
        },
        {
            name: "get_product_details",
            description: "Obtiene ficha tecnica completa, disponibilidad y precio directo en MXN por SKU.",
            inputSchema: {
                type: "object",
                properties: {
                    sku: { type: "string", description: "SKU del articulo (ej. 'A-CPUINT4520' o 'CPUINT4520')" }
                },
                required: ["sku"]
            },
            execute: toolGetProductDetails
        },
        {
            name: "add_to_cart",
            description: "Agrega un articulo real al carrito de compras en MXN y actualiza totales.",
            inputSchema: {
                type: "object",
                properties: {
                    sku: { type: "string", description: "SKU del articulo a agregar" },
                    quantity: { type: "number", description: "Cantidad de piezas (defecto 1)" }
                },
                required: ["sku"]
            },
            execute: toolAddToCart
        },
        {
            name: "get_cart_and_checkout",
            description: "Devuelve el resumen del carrito actual en MXN y la URL lista para pagar en checkout.",
            inputSchema: {
                type: "object",
                properties: {}
            },
            execute: toolGetCartAndCheckout
        }
    ];

    function registerWebMCP() {
        try {
            if ("modelContext" in navigator && navigator.modelContext) {
                if (typeof navigator.modelContext.provideContext === "function") {
                    navigator.modelContext.provideContext({ tools: toolDefs });
                } else if (typeof navigator.modelContext.registerTool === "function") {
                    toolDefs.forEach(function (def) {
                        try {
                            navigator.modelContext.registerTool(def);
                        } catch (err) {}
                    });
                }
            }
        } catch (e) {}
    }

    registerWebMCP();
})();
