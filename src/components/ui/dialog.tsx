"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { createPortal } from "react-dom"
import { useTranslations } from "next-intl"
import { XIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50",
        className
      )}
      {...props}
    />
  )
}

// Localized close button: the accessible name follows the UI language.
function DialogCloseButton() {
  const t = useTranslations("common")
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      className="ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
    >
      <XIcon />
      <span className="sr-only">{t("close")}</span>
    </DialogPrimitive.Close>
  )
}

// The dock node rendered by DialogContent below the scroll region; a
// DialogFooter (wherever it sits in the tree, even inside a <form>) portals
// its visible box here so the action row never overlaps the scrolled content
// (iteration #20 — the sticky-footer overlay clipped form fields).
const DialogFooterDockContext = React.createContext<HTMLDivElement | null>(null)

// Drag-to-dismiss (iteration #21): the mobile sheet follows the finger from
// its handle strip and closes past the threshold — the standard bottom-sheet
// affordance; the handle exists exactly to be grabbed. Implemented with
// passive touch listeners (no preventDefault — the page behind is locked by
// Radix anyway) and a hidden Close relay for the dismissal itself.
const DRAG_DISMISS_THRESHOLD = 72;
const DRAG_FOLLOW_MAX = 240;

function DialogContent({
  className,
  children,
  showCloseButton = true,
  bodyClassName,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  /** Overrides the scroll region's default padding/gap (e.g. the «Ещё» sheet). */
  bodyClassName?: string
}) {
  const [dock, setDock] = React.useState<HTMLDivElement | null>(null)
  const [dragY, setDragY] = React.useState(0)
  const [dragging, setDragging] = React.useState(false)
  const [dragDismiss, setDragDismiss] = React.useState(false)
  const dragStart = React.useRef<{ x: number; y: number } | null>(null)
  const closeRelayRef = React.useRef<HTMLButtonElement | null>(null)

  const onHandleTouchStart = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch === undefined) return;
    dragStart.current = { x: touch.clientX, y: touch.clientY };
  };
  const onHandleTouchMove = (event: React.TouchEvent) => {
    const start = dragStart.current;
    const touch = event.touches[0];
    if (start === null || event.touches.length !== 1 || touch === undefined) return;
    const dy = touch.clientY - start.y;
    const dx = touch.clientX - start.x;
    if (dy <= 0 || Math.abs(dx) > dy) return; // only deliberate downward pulls
    setDragging(true);
    setDragY(Math.min(dy, DRAG_FOLLOW_MAX));
  };
  const onHandleTouchEnd = () => {
    if (dragStart.current === null && !dragging) return;
    dragStart.current = null;
    if (!dragging) return;
    setDragging(false);
    if (dragY >= DRAG_DISMISS_THRESHOLD) {
      // Instant dismissal from the dragged position — the exit slide-in
      // animation would snap the sheet back to the top first (animations
      // override the inline transform), so it is disabled for this path.
      setDragDismiss(true);
      closeRelayRef.current?.click();
    }
    setDragY(0);
  };

  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        data-drag-dismiss={dragDismiss ? "true" : undefined}
        style={{
          ...(dragY > 0 ? { transform: `translateY(${dragY}px)` } : {}),
          transition: dragging ? "none" : "transform 200ms ease-out",
        }}
        className={cn(
          "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed z-50 flex flex-col border shadow-lg duration-200",
          // Mobile: bottom sheet (plans/016 A1 + iteration #20) — the body
          // scrolls BETWEEN the handle and the docked footer, so the action
          // buttons can never cover form fields (the old sticky footer did).
          "bottom-0 left-0 right-0 max-h-[85dvh] w-full max-w-none rounded-t-2xl data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
          // sm+: centered card, as before.
          "sm:top-[50%] sm:bottom-auto sm:left-[50%] sm:right-auto sm:max-h-[85dvh] sm:w-full sm:max-w-lg sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-lg sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
          className
        )}
        {...props}
      >
        {/* The grab strip: the visible 40x6 bar inside a full-width touch
            zone — too small to hit on its own. touch-none keeps the browser
            from turning the pull into a scroll of anything behind. */}
        <div
          data-slot="dialog-handle"
          aria-hidden="true"
          className="mx-auto mb-2 mt-3 flex w-full touch-none justify-center py-2.5 sm:hidden"
          onTouchStart={onHandleTouchStart}
          onTouchMove={onHandleTouchMove}
          onTouchEnd={onHandleTouchEnd}
          onTouchCancel={onHandleTouchEnd}
        >
          <span className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
        </div>
        <DialogFooterDockContext.Provider value={dock}>
          <div
            data-slot="dialog-scroll"
            className={cn(
              "grid min-h-0 flex-1 gap-4 overflow-y-auto overscroll-contain",
              bodyClassName ?? "px-6 pb-6 pt-0 sm:pt-6"
            )}
          >
            {children}
          </div>
        </DialogFooterDockContext.Provider>
        {/* The docked action row; empty (zero-height) for dialogs without a
            DialogFooter — custom layouts like the «Ещё» sheet are unaffected. */}
        <div data-slot="dialog-footer-dock" ref={setDock} className="shrink-0 empty:hidden" />
        {/* Dismiss relay for the drag gesture (mobile sheets only). */}
        <DialogPrimitive.Close ref={closeRelayRef} aria-hidden tabIndex={-1} className="hidden" />
        {showCloseButton && <DialogCloseButton />}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      // min-w-0 (iteration #59): the scroll region is a grid; a grid item
      // defaults to min-width:auto, so a wide child (title + header buttons)
      // sized the auto track past the card edge instead of truncating — the
      // «кривая форма» of the record dialog. min-w-0 lets the header shrink
      // to the card; the inner row keeps its own min-w-0/truncate.
      className={cn("flex min-w-0 flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

/** Is this child a submit button (needs a form-association bridge)? */
function isSubmitButton(
  child: React.ReactNode,
): child is React.ReactElement<React.ButtonHTMLAttributes<HTMLButtonElement>> {
  return React.isValidElement(child) && (child.props as { type?: unknown }).type === "submit"
}

function DialogFooter({ className, children, ...props }: React.ComponentProps<"div">) {
  const dock = React.useContext(DialogFooterDockContext)
  const relayRef = React.useRef<HTMLButtonElement | null>(null)
  // Submit buttons keep working from the dock: their click is relayed to a
  // hidden submit button rendered in place (inside the owning <form>), so
  // native form submission is preserved wherever the footer sits in the tree.
  const docked = React.Children.map(children, (child) => {
    if (isSubmitButton(child)) {
      const { onClick } = child.props
      return React.cloneElement(child, {
        onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
          onClick?.(event)
          if (!event.defaultPrevented) relayRef.current?.click()
        },
      })
    }
    return child
  })
  if (dock === null) {
    // Outside a DialogContent (defensive): render in place, no docking.
    return (
      <div data-slot="dialog-footer" className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props}>
        {children}
      </div>
    )
  }
  return (
    <>
      <button type="submit" ref={relayRef} aria-hidden="true" tabIndex={-1} className="hidden" />
      {createPortal(
        <div
          data-slot="dialog-footer"
          className={cn(
            // Docked action row (iteration #20): always visible at the sheet's
            // bottom edge — the body scrolls above it, never behind it.
            "flex flex-col-reverse gap-2 border-t bg-background px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]",
            "sm:flex-row sm:justify-end sm:border-0 sm:pt-0 sm:pb-6",
            className
          )}
          {...props}
        >
          {docked}
        </div>,
        dock,
      )}
    </>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
