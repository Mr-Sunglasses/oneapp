import 'server-only';
import type { ServerToolModule } from './_server';
import dnsLookup from './dns-lookup/server';
import domainLookup from './domain-lookup/server';
import sslCertificateChecker from './ssl-certificate-checker/server';
import emailDnsCheck from './email-dns-check/server';
import whatsMyIp from './whats-my-ip/server';
import httpCheck from './http-check/server';
import redirectTracer from './redirect-tracer/server';
import linkPreview from './link-preview/server';
import currencyConverter from './currency-converter/server';
import encryptedPastebin from './encrypted-pastebin/server';
import urlShortener from './url-shortener/server';
import fileDrop from './file-drop/server';

/**
 * Server tool dispatcher map. Imported only by the API route handler, never
 * by the shell or proxy, so server-only dependencies stay out of other bundles.
 */
export const serverTools: Record<string, ServerToolModule> = {
  'dns-lookup': dnsLookup,
  'domain-lookup': domainLookup,
  'ssl-certificate-checker': sslCertificateChecker,
  'email-dns-check': emailDnsCheck,
  'whats-my-ip': whatsMyIp,
  'http-check': httpCheck,
  'redirect-tracer': redirectTracer,
  'link-preview': linkPreview,
  'currency-converter': currencyConverter,
  'encrypted-pastebin': encryptedPastebin,
  'url-shortener': urlShortener,
  'file-drop': fileDrop,
};
