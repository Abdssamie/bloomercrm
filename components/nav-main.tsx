"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import {
  type ReadonlyURLSearchParams,
  usePathname,
  useSearchParams,
} from "next/navigation";
import { Suspense } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";

export interface NavMainItem {
  title: string;
  url: string;
  icon?: LucideIcon;
  dataTour?: string;
  isActive?: boolean;
  items?: {
    title: string;
    url: string;
    isActive?: boolean;
  }[];
}

function splitUrl(url: string): { path: string; query: URLSearchParams | null } {
  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) {
    return { path: url, query: null };
  }
  return {
    path: url.slice(0, queryIndex),
    query: new URLSearchParams(url.slice(queryIndex + 1)),
  };
}

function matchesQuery(
  expected: URLSearchParams,
  actual: ReadonlyURLSearchParams | null,
): boolean {
  if (!actual) return false;
  for (const [key, value] of expected.entries()) {
    if (actual.get(key) !== value) {
      return false;
    }
  }
  return true;
}

function isUrlActive(
  url: string,
  pathname: string,
  searchParams: ReadonlyURLSearchParams | null,
  allUrls: string[],
): boolean {
  const { path, query } = splitUrl(url);
  if (query) {
    return pathname === path && matchesQuery(query, searchParams);
  }

  const pathMatches =
    path === "/"
      ? pathname === "/"
      : pathname === path || pathname.startsWith(`${path}/`);
  if (!pathMatches) {
    return false;
  }

  const hasSpecificQueryMatch = allUrls.some((candidate) => {
    if (candidate === url) return false;
    const parsed = splitUrl(candidate);
    return (
      parsed.query !== null &&
      parsed.path === pathname &&
      matchesQuery(parsed.query, searchParams)
    );
  });

  return !hasSpecificQueryMatch;
}

function NavMainContent({
  label,
  items,
  pathname,
  searchParams,
}: {
  label: string;
  items: NavMainItem[];
  pathname: string;
  searchParams: ReadonlyURLSearchParams | null;
}) {
  const allUrls = items.map((item) => item.url);

  const shouldBeOpen = (item: NavMainItem) => {
    if (item.isActive) return true;
    return (
      item.items?.some((subItem) =>
        isUrlActive(subItem.url, pathname, searchParams, allUrls),
      ) || false
    );
  };

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          const isCurrent = isUrlActive(item.url, pathname, searchParams, allUrls);

          return (
            <Collapsible
              key={item.title}
              asChild
              defaultOpen={shouldBeOpen(item)}
              className="group/collapsible"
            >
              <SidebarMenuItem>
                {item.items?.length ? (
                  <>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tooltip={item.title}
                        aria-label={item.title}
                        className="cursor-pointer"
                      >
                        {item.icon && <item.icon />}
                        <span>{item.title}</span>
                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {item.items.map((subItem) => (
                          <SidebarMenuSubItem key={subItem.title}>
                            <SidebarMenuSubButton
                              asChild
                              className="cursor-pointer"
                              isActive={isUrlActive(
                                subItem.url,
                                pathname,
                                searchParams,
                                item.items?.map((entry) => entry.url) ?? [],
                              )}
                            >
                              <Link href={subItem.url}>
                                <span>{subItem.title}</span>
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </>
                ) : (
                  <SidebarMenuButton
                    asChild
                    tooltip={item.title}
                    className="cursor-pointer"
                    isActive={isCurrent}
                    data-tour={item.dataTour}
                  >
                    <Link href={item.url} aria-label={item.title}>
                      {item.icon && <item.icon />}
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                )}
              </SidebarMenuItem>
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}

function NavMainWithSearchParams({
  label,
  items,
  pathname,
}: {
  label: string;
  items: NavMainItem[];
  pathname: string;
}) {
  const searchParams = useSearchParams();
  return (
    <NavMainContent
      label={label}
      items={items}
      pathname={pathname}
      searchParams={searchParams}
    />
  );
}

export function NavMain({
  label,
  items,
}: {
  label: string;
  items: NavMainItem[];
}) {
  const pathname = usePathname();

  return (
    <Suspense
      fallback={
        <NavMainContent
          label={label}
          items={items}
          pathname={pathname}
          searchParams={null}
        />
      }
    >
      <NavMainWithSearchParams
        label={label}
        items={items}
        pathname={pathname}
      />
    </Suspense>
  );
}
