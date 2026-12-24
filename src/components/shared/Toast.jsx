import { Toaster } from 'sonner'

export default function Toast() {
  return (
    <Toaster
      position="bottom-center"
      // Clear of the tab bar and the home indicator
      mobileOffset={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))', left: 12, right: 12 }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: 'flex items-center gap-2 w-full rounded-xl py-2.5 pl-4 pr-2 text-sm shadow-lg bg-gray-900 text-gray-100 dark:bg-gray-800 dark:text-gray-100',
          success: '!bg-emerald-600 !text-white dark:!bg-emerald-600',
          error: '!bg-red-600 !text-white dark:!bg-red-600',
          warning: '!bg-amber-500 !text-white dark:!bg-amber-500',
          title: 'font-medium leading-snug',
          content: 'min-w-0 flex-1',
          actionButton: '!bg-white/15 !text-white text-xs font-semibold rounded-lg h-8 pointer-coarse:h-10 px-3 hover:!bg-white/25 transition-colors cursor-pointer whitespace-nowrap',
          closeButton: 'order-last flex h-7 w-7 pointer-coarse:h-10 pointer-coarse:w-10 shrink-0 items-center justify-center rounded-lg cursor-pointer hover:!bg-white/10 [&>svg]:h-4 [&>svg]:w-4 !bg-transparent !text-gray-300 hover:!text-white !border-0 !shadow-none',
        },
      }}
      closeButton
    />
  )
}
