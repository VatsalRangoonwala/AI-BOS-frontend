import type { Metadata } from "next";

import { AIWorkspace } from "@/components/ai";

export const metadata: Metadata = { title: "AI Assistant" };

export default function AIAssistantPage() {
  return <AIWorkspace />;
}
