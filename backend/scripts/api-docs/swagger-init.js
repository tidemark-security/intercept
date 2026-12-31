// Use the signed-in session for local requests. Never submit the schema to a validator.
SwaggerUIBundle({
  url: "./openapi.json",
  dom_id: "#swagger-ui",
  deepLinking: true,
  validatorUrl: null,
  presets: [SwaggerUIBundle.presets.apis, SwaggerUIBundle.SwaggerUIStandalonePreset],
  requestInterceptor(request) {
    if (new URL(request.url, location.href).origin !== location.origin) {
      throw new Error("Only same-origin API requests are permitted");
    }
    if (!/^(GET|HEAD|OPTIONS)$/i.test(request.method)) {
      const token = document.cookie.split("; ").find(cookie => cookie.startsWith("XSRF-TOKEN="));
      if (token) request.headers["X-XSRF-TOKEN"] = decodeURIComponent(token.slice("XSRF-TOKEN=".length));
    }
    return request;
  },
});
