import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AuthErrorPage() {
  return (
    <main className="bg-background flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Authentication could not be completed</CardTitle>
          <CardDescription>
            The sign-in callback was cancelled or expired. Start a new sign-in
            session to continue.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          If this keeps happening, verify that your WorkOS redirect URI and
          cookie password match your deployment settings.
        </CardContent>
        <CardFooter className="flex gap-2">
          <Button asChild>
            <Link href="/sign-in">Try again</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">Back to overview</Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
