import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { cn, toArabicDigits } from "@/lib/utils";
import { Button, EmptyState, ErrorState, PaginationBar } from "@/components/ui/primitives";

describe("ecomerceNext Utility Helpers", () => {
  it("converts western digits to Arabic-Indic numerals when Arabic locale is active", () => {
    expect(toArabicDigits("100%", true)).toBe("١٠٠%");
    expect(toArabicDigits("100%", false)).toBe("100%");
    expect(toArabicDigits(2026, true)).toBe("٢٠٢٦");
  });

  it("merges Tailwind classes cleanly via cn()", () => {
    expect(cn("px-2", "px-4", "text-red-500")).toBe("px-4 text-red-500");
  });
});

describe("ecomerceNext Core UI Primitives", () => {
  it("renders EmptyState with title, description, and action", () => {
    render(
      <EmptyState
        title="No matching parts"
        description="Try another OEM reference"
        action={<Button>Clear Filters</Button>}
      />
    );
    expect(screen.getByText("No matching parts")).toBeInTheDocument();
    expect(screen.getByText("Try another OEM reference")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear Filters" })).toBeInTheDocument();
  });

  it("renders ErrorState and invokes retry callback", () => {
    const onRetry = vi.fn();
    render(<ErrorState title="Connection Error" message="Backend unreachable" onRetry={onRetry} />);
    expect(screen.getByText("Connection Error")).toBeInTheDocument();
    expect(screen.getByText("Backend unreachable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("navigates pages via PaginationBar", () => {
    const onPageChange = vi.fn();
    render(<PaginationBar currentPage={2} lastPage={5} onPageChange={onPageChange} />);
    fireEvent.click(screen.getByRole("button", { name: "3" }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});
