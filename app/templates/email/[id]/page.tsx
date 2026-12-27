import { BaseLayout } from "@/components/layouts/base-layout";
import { EmailTemplateEditor } from "@/components/templates/email-template-editor";

export default async function EditEmailTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <BaseLayout
      title="Edit email template"
      description="Update copy, merge variables, and preview against sample or workspace records"
    >
      <EmailTemplateEditor templateId={id} />
    </BaseLayout>
  );
}
