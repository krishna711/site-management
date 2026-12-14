"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Loader2, Save, Settings } from "lucide-react";
import type { BusinessProfile } from "@/db/schema";

interface ProjectDetail {
  id: number;
  name: string;
  domain: string;
  gscProperty: string | null;
  ga4PropertyId: string | null;
  seoPlugin: "seopress" | "yoast" | "rankmath" | "other";
  hasWpRocket: boolean;
  businessProfileJson: BusinessProfile | null;
}

export default function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [domain, setDomain] = useState("");
  const [name, setName] = useState("");
  const [gscProperty, setGscProperty] = useState("");
  const [seoPlugin, setSeoPlugin] = useState<
    "seopress" | "yoast" | "rankmath" | "other"
  >("seopress");
  const [hasWpRocket, setHasWpRocket] = useState(true);

  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("LocalBusiness");
  const [telephone, setTelephone] = useState("");
  const [email, setEmail] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [addressLocality, setAddressLocality] = useState("");
  const [addressRegion, setAddressRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [addressCountry, setAddressCountry] = useState("US");
  const [priceRange, setPriceRange] = useState("");
  const [openingHours, setOpeningHours] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [socialLinksText, setSocialLinksText] = useState("");

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/projects/${id}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load site");
        const p: ProjectDetail = json.project;
        setDomain(p.domain);
        setName(p.name);
        setGscProperty(p.gscProperty ?? "");
        setSeoPlugin(p.seoPlugin);
        setHasWpRocket(p.hasWpRocket);

        const bp = p.businessProfileJson ?? {};
        setBusinessName(bp.businessName ?? p.name);
        setBusinessType(bp.businessType || "LocalBusiness");
        setTelephone(bp.telephone ?? "");
        setEmail(bp.email ?? "");
        setStreetAddress(bp.streetAddress ?? "");
        setAddressLocality(bp.addressLocality ?? "");
        setAddressRegion(bp.addressRegion ?? "");
        setPostalCode(bp.postalCode ?? "");
        setAddressCountry(bp.addressCountry || "US");
        setPriceRange(bp.priceRange ?? "");
        setOpeningHours(bp.openingHours ?? "");
        setLogoUrl(bp.logoUrl ?? "");
        setSocialLinksText((bp.socialLinks ?? []).join("\n"));
      } catch (err) {
        setBanner({
          type: "err",
          text: err instanceof Error ? err.message : "Failed to load settings",
        });
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  const socialLinks = useMemo(
    () =>
      socialLinksText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    [socialLinksText]
  );

  const schemaPreview = useMemo(() => {
    const obj: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": businessType || "LocalBusiness",
      name: businessName || name,
      url: `https://${domain}`,
    };
    if (
      streetAddress ||
      addressLocality ||
      addressRegion ||
      postalCode ||
      addressCountry
    ) {
      obj.address = {
        "@type": "PostalAddress",
        ...(streetAddress ? { streetAddress } : {}),
        ...(addressLocality ? { addressLocality } : {}),
        ...(addressRegion ? { addressRegion } : {}),
        ...(postalCode ? { postalCode } : {}),
        ...(addressCountry ? { addressCountry } : {}),
      };
    }
    if (telephone) obj.telephone = telephone;
    if (email) obj.email = email;
    if (priceRange) obj.priceRange = priceRange;
    if (openingHours) obj.openingHours = openingHours;
    if (logoUrl) obj.logo = logoUrl;
    if (socialLinks.length > 0) obj.sameAs = socialLinks;

    return `<script type="application/ld+json">\n${JSON.stringify(obj, null, 2)}\n</script>`;
  }, [
    businessType,
    businessName,
    name,
    domain,
    streetAddress,
    addressLocality,
    addressRegion,
    postalCode,
    addressCountry,
    telephone,
    email,
    priceRange,
    openingHours,
    logoUrl,
    socialLinks,
  ]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          gscProperty: gscProperty || null,
          seoPlugin,
          hasWpRocket,
          businessProfileJson: {
            businessName: businessName.trim() || undefined,
            businessType: businessType.trim() || "LocalBusiness",
            telephone: telephone.trim() || undefined,
            email: email.trim() || undefined,
            streetAddress: streetAddress.trim() || undefined,
            addressLocality: addressLocality.trim() || undefined,
            addressRegion: addressRegion.trim() || undefined,
            postalCode: postalCode.trim() || undefined,
            addressCountry: addressCountry.trim() || "US",
            priceRange: priceRange.trim() || undefined,
            openingHours: openingHours.trim() || undefined,
            logoUrl: logoUrl.trim() || undefined,
            socialLinks,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");
      setBanner({
        type: "ok",
        text: "Site settings saved. Future AI schema & local SEO suggestions will use these exact details.",
      });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Save failed",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-[95%] max-w-[1200px] py-8 lg:w-[80%]">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-base font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>

      <header className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <Settings className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Site Settings &amp; Business Profile
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400">
            {domain || "Loading..."} — pre-fills JSON-LD schema &amp; local SEO
            suggestions (no placeholders)
          </p>
        </div>
      </header>

      {banner && (
        <div
          className={`mb-6 flex items-center justify-between rounded-lg border px-4 py-3 text-base ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
          }`}
        >
          <span>{banner.text}</span>
          <button
            onClick={() => setBanner(null)}
            className="ml-4 text-sm font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-base text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading site settings...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSave}
            className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2"
          >
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              General &amp; WordPress Config
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Site Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  GSC Property
                </label>
                <input
                  placeholder="sc-domain:example.com"
                  value={gscProperty}
                  onChange={(e) => setGscProperty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  SEO Plugin
                </label>
                <select
                  value={seoPlugin}
                  onChange={(e) =>
                    setSeoPlugin(
                      e.target.value as
                        | "seopress"
                        | "yoast"
                        | "rankmath"
                        | "other"
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="seopress">SEOPress</option>
                  <option value="yoast">Yoast SEO</option>
                  <option value="rankmath">Rank Math</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-base text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={hasWpRocket}
                    onChange={(e) => setHasWpRocket(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Uses WP Rocket Cache (?nowprocket verify)
                </label>
              </div>
            </div>

            <hr className="border-slate-200 dark:border-slate-800" />

            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Business &amp; Schema Details (LocalBusiness / Organization)
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Business Name
                </label>
                <input
                  placeholder="Kwik Kar Lube & Tune Of Midlothian"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Schema @type
                </label>
                <input
                  placeholder="LocalBusiness, AutoRepair, Organization..."
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Phone Number
                </label>
                <input
                  placeholder="+19727755945"
                  value={telephone}
                  onChange={(e) => setTelephone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Email
                </label>
                <input
                  type="email"
                  placeholder="info@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Street Address
                </label>
                <input
                  placeholder="600 East Main Street"
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  City (addressLocality)
                </label>
                <input
                  placeholder="Midlothian"
                  value={addressLocality}
                  onChange={(e) => setAddressLocality(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  State / Region (addressRegion)
                </label>
                <input
                  placeholder="TX"
                  value={addressRegion}
                  onChange={(e) => setAddressRegion(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Postal Code
                </label>
                <input
                  placeholder="76065"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Country Code
                </label>
                <input
                  placeholder="US"
                  value={addressCountry}
                  onChange={(e) => setAddressCountry(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Opening Hours
                </label>
                <input
                  placeholder="Mo-Fr 08:00-18:00, Sa 08:00-17:00"
                  value={openingHours}
                  onChange={(e) => setOpeningHours(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Price Range
                </label>
                <input
                  placeholder="$$"
                  value={priceRange}
                  onChange={(e) => setPriceRange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Logo URL
                </label>
                <input
                  placeholder="https://example.com/wp-content/uploads/logo.png"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Social Media &amp; Profile Links (one URL per line for{" "}
                  <code>sameAs</code>)
                </label>
                <textarea
                  rows={4}
                  placeholder={
                    "https://www.facebook.com/yourpage\nhttps://www.instagram.com/yourhandle\nhttps://maps.google.com/?cid=..."
                  }
                  value={socialLinksText}
                  onChange={(e) => setSocialLinksText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-base font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? "Saving..." : "Save Site Settings"}
              </button>
            </div>
          </form>

          {/* Live JSON-LD Preview */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Ready-to-Use JSON-LD Preview
              </h2>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(schemaPreview);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800 dark:text-indigo-400"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <pre className="max-h-[600px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
              {schemaPreview}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
