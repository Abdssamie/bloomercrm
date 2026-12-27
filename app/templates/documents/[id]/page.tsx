import { BaseLayout } from "@/components/layouts/base-layout";
import { PdfTemplateEditor } from "@/components/templates/pdf-template-editor";

export default async function EditDocumentTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <BaseLayout
      title="Edit document template"
      description="Update HTML, CSS, and placeholders with a live sample preview"
    >
      <PdfTemplateEditor templateId={id} />
    </BaseLayout>
  );
}
