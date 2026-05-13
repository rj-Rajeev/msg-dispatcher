import type { Metadata } from "next";
import Link from "next/link";
import { Check, Clock, Users, BarChart2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "PulseReach — WhatsApp Campaigns for Teams",
  description:
    "Send personalized WhatsApp campaigns with CSV import, templates, and delivery analytics. Scales with Redis queues and Twilio/Meta integrations.",
  openGraph: {
    title: "PulseReach — WhatsApp Campaigns for Teams",
    description:
      "Send personalized WhatsApp campaigns with CSV import, templates, and delivery analytics. Scales with Redis queues and Twilio/Meta integrations.",
    url: process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000",
    images: [
      {
        url: "/og-image.svg",
        width: 1200,
        height: 630,
        alt: "PulseReach — WhatsApp campaigns",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PulseReach — WhatsApp Campaigns for Teams",
    description:
      "Send personalized WhatsApp campaigns with CSV import, templates, and delivery analytics.",
    images: ["/og-image.svg"],
  },
};

function Feature({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="mb-4">
      <div className="flex items-start gap-3">
        <span className="mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Check className="h-4 w-4" />
        </span>
        <div>
          <div className="font-semibold">{title}</div>
          <div className="text-sm text-muted-foreground">{children}</div>
        </div>
      </div>
    </li>
  );
}

export default function LandingPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-20 text-white">
      <header className="grid gap-8 md:grid-cols-2 md:items-center">
        <div>
          <h1 className="text-4xl font-extrabold leading-tight">PulseReach — WhatsApp campaigns that scale</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Built for product and ops teams — import contacts, craft templates, and deliver
            personalized messages with monitoring and retries out of the box.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/auth/signup">
              <Button size="lg">Get started — free</Button>
            </Link>
            <Link href="/auth/signin">
              <Button variant="secondary" size="lg">
                Sign in
              </Button>
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap gap-6 text-sm text-muted-foreground">
            <div className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>Templates · Preview</span>
            </div>
            <div className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <span>Scheduled & recurring sends</span>
            </div>
            <div className="inline-flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-primary" />
              <span>Delivery analytics</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/6 bg-white/[0.02] p-6">
          <div className="text-sm text-muted-foreground">Live demo</div>
          <div className="mt-4 grid gap-3">
            <div className="rounded bg-[#06060a] p-3 font-mono text-xs">{`Template: Hello {{name}}, your code is 1234`}</div>
            <div className="rounded bg-[#06060a] p-3 font-mono text-xs">Contacts: +1 555-123-4567 · +1 555-987-6543</div>
            <div className="rounded bg-[#06060a] p-3 font-mono text-xs">Queue: 12 waiting · 2 sending</div>
          </div>
        </div>
      </header>

      <section className="mt-16 grid gap-8 md:grid-cols-3">
        <div className="rounded-xl border border-white/6 bg-white/[0.02] p-6">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-primary" />
            <div>
              <div className="font-semibold">Audience management</div>
              <div className="text-sm text-muted-foreground">CSV import, de-duplication, tags and filters.</div>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-white/6 bg-white/[0.02] p-6">
          <div className="flex items-center gap-3">
            <Sparkles className="h-6 w-6 text-primary" />
            <div>
              <div className="font-semibold">Templates</div>
              <div className="text-sm text-muted-foreground">Personalize with variables and preview before sending.</div>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-white/6 bg-white/[0.02] p-6">
          <div className="flex items-center gap-3">
            <BarChart2 className="h-6 w-6 text-primary" />
            <div>
              <div className="font-semibold">Analytics</div>
              <div className="text-sm text-muted-foreground">Delivery, failed messages and campaign trends at a glance.</div>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold">Why teams choose PulseReach</h2>
        <ul className="mt-6 grid gap-6 md:grid-cols-2">
          <Feature title="Reliable delivery">Retries, rate limiting, and provider fallbacks.</Feature>
          <Feature title="Fast onboarding">Import CSVs and connect Twilio or Meta in minutes.</Feature>
          <Feature title="Compliant opt-ins">Track WhatsApp opt-in per contact and respect preferences.</Feature>
          <Feature title="Scales with Redis">Background workers and queues for large audiences.</Feature>
        </ul>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold">Pricing</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-white/6 bg-white/[0.02] p-6 text-center">
            <div className="text-sm text-muted-foreground">Starter</div>
            <div className="mt-2 text-3xl font-bold">Free</div>
            <div className="mt-4 text-sm text-muted-foreground">Up to 1,000 messages / month</div>
            <div className="mt-6">
              <Button>Get started</Button>
            </div>
          </div>
          <div className="rounded-xl border border-white/6 bg-white/[0.02] p-6 text-center">
            <div className="text-sm text-muted-foreground">Growth</div>
            <div className="mt-2 text-3xl font-bold">$49</div>
            <div className="mt-4 text-sm text-muted-foreground">Per month · 10k messages</div>
            <div className="mt-6">
              <Button>Buy</Button>
            </div>
          </div>
          <div className="rounded-xl border border-white/6 bg-white/[0.02] p-6 text-center">
            <div className="text-sm text-muted-foreground">Enterprise</div>
            <div className="mt-2 text-3xl font-bold">Contact us</div>
            <div className="mt-4 text-sm text-muted-foreground">Custom SLAs, dedicated support</div>
            <div className="mt-6">
              <Button>Contact sales</Button>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold">Testimonials</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          <blockquote className="rounded-xl border border-white/6 bg-white/[0.02] p-6">
            <div className="text-sm text-muted-foreground">&ldquo;PulseReach reduced our delivery incidents and made onboarding new teams trivial.&rdquo;</div>
            <div className="mt-3 font-semibold">— Maya, Growth</div>
          </blockquote>
          <blockquote className="rounded-xl border border-white/6 bg-white/[0.02] p-6">
            <div className="text-sm text-muted-foreground">&ldquo;We migrated from a homegrown solution — reliability is night and day.&rdquo;</div>
            <div className="mt-3 font-semibold">— Arjun, Ops</div>
          </blockquote>
          <blockquote className="rounded-xl border border-white/6 bg-white/[0.02] p-6">
            <div className="text-sm text-muted-foreground">&ldquo;Templates and previews saved our team hours every week.&rdquo;</div>
            <div className="mt-3 font-semibold">— Lena, Product</div>
          </blockquote>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold">FAQ</h2>
        <div className="mt-6 grid gap-4">
          <details className="rounded-xl border border-white/6 bg-white/[0.02] p-4">
            <summary className="font-semibold">Do you support Twilio and Meta WhatsApp?</summary>
            <div className="mt-2 text-sm text-muted-foreground">Yes — you can connect either provider per organization.</div>
          </details>
          <details className="rounded-xl border border-white/6 bg-white/[0.02] p-4">
            <summary className="font-semibold">How do you handle consent?</summary>
            <div className="mt-2 text-sm text-muted-foreground">Contacts track a `whatsappOptIn` flag and you can filter audiences accordingly.</div>
          </details>
        </div>
      </section>

      <footer className="mt-20 border-t border-white/6 pt-8 text-sm text-muted-foreground">
        <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
          <div>© {new Date().getFullYear()} PulseReach</div>
          <div className="flex gap-4">
            <Link href="/auth/signup">Sign up</Link>
            <Link href="/auth/signin">Sign in</Link>
            <Link href="/privacy">Privacy</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
