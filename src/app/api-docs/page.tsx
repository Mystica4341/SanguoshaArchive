import type { Metadata } from "next";
import { SwaggerDocsClient } from "@/components/SwaggerDocsClient";

export const metadata: Metadata = {
  title: "Swagger UI — Tam Quốc Sát Archive API",
  description:
    "Tài liệu Swagger / OpenAPI 3.0.3 tương tác cho toàn bộ REST API của Tam Quốc Sát Archive.",
};

export default function ApiDocsPage() {
  return <SwaggerDocsClient />;
}
