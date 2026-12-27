import { BaseLayout } from "@/components/layouts/base-layout";
import { EmailTemplateEditor } from "@/components/templates/email-template-editor";

export default function NewEmailTemplatePage() {
  return (
    <BaseLayout
      title="New email template"
      description="Write reusable outreach copy with merge variables and live preview"
    >
      <EmailTemplateEditor />
    </BaseLayout>
  );
}
