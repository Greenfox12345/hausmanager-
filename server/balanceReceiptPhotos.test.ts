import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { normalizeReceiptPhotos, ReceiptPhotos } from "../client/src/components/ReceiptPhotos";
import balanceDe from "../client/public/locales/de/balance.json";

const photo = { url: "/manus-storage/beleg.jpg", filename: "Kassenzettel.jpg" };

// Vitest nutzt hier klassischen JSX-Transform, Vite dagegen die automatische Laufzeit.
beforeAll(() => vi.stubGlobal("React", React));
afterAll(() => vi.unstubAllGlobals());

describe("Belegvorschau für Bilanz und Verlauf", () => {
  it.each([null, undefined, "", "kein JSON", {}, [null, {}, { url: "" }]].map(value => ({ value })))("blendet leere oder beschädigte Referenzen aus", ({ value }) => {
    expect(normalizeReceiptPhotos(value)).toEqual([]);
    expect(renderToStaticMarkup(createElement(ReceiptPhotos, { photos: value }))).toBe("");
  });

  it("liest aktuelle Referenzen und ältere serialisierte JSON-Werte", () => {
    expect(normalizeReceiptPhotos([photo])).toEqual([photo]);
    expect(normalizeReceiptPhotos(JSON.stringify([photo]))).toEqual([photo]);
    expect(normalizeReceiptPhotos([photo.url])).toEqual([{ url: photo.url, filename: "" }]);
  });

  it("zeigt je Beleg einen übersetzten und tastaturbedienbaren Vorschaubutton", async () => {
    const i18n = createInstance();
    await i18n.init({ lng: "de", fallbackLng: "de", resources: { de: { balance: balanceDe, common: {} } }, interpolation: { escapeValue: false } });
    const html = renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(ReceiptPhotos, { photos: [photo, { ...photo, url: "/manus-storage/beleg2.jpg" }] })));
    expect(html.match(/<button /g)).toHaveLength(2);
    expect(html).toContain('aria-label="Belegfoto 1"');
    expect(html).toContain('aria-label="Belegfoto 2"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("Belegfotos");
  });
});
