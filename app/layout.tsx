import type { Metadata } from "next";
import "@fontsource-variable/archivo/wght.css";
import "@xyflow/react/dist/base.css";
import "./globals.css";
import "@/components/gym.css";
import "@/components/mock-interview.css";

export const metadata: Metadata = {
  title: { default: "Systemlab", template: "%s | Systemlab" },
  description: "Practise system design by fixing systems that break. Change the design, press Run, see what gave way.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
