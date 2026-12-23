import { Suspense } from "react";
import { Sandbox } from "@/components/sandbox";
export const metadata = { title: "Sandbox" };
export default function SandboxPage() { return <Suspense fallback={<main className="stage" />}><Sandbox /></Suspense>; }
