import type { Metadata } from "next";
import { LabBar } from "@/lab/LabBar";
import "./lab.css";

export const metadata: Metadata = { title: "SunMer UV Lab", robots: { index: false, follow: false } };

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lab">
      <LabBar />
      {children}
    </div>
  );
}
