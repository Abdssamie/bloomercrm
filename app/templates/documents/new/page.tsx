import { BaseLayout } from "@/components/layouts/base-layout";
import { PdfTemplateEditor } from "@/components/templates/pdf-template-editor";

export default function NewDocumentTemplatePage() {
  return (
    <BaseLayout
      title="New document template"
      description="Design an HTML and CSS template for printable invoices and contracts"
    >
      <PdfTemplateEditor />
    </BaseLayout>
  );
}
