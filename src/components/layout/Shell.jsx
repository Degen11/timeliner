import { useLocation } from 'react-router-dom'
import clsx from 'clsx'
import Header from './Header'
import Footer from './Footer'
import BottomTabBar from './BottomTabBar'
import Toast from '@/components/shared/Toast'
import useTimelineStore from '@/store/useTimelineStore'
import { IS_FIRST_VISIT } from '@/lib/dataService'
import { useState } from 'react'
import { ToolbarContext, FooterContext, SidebarContext, MobileTabContext, BareContext } from './shellContexts'

export default function Shell({ children }) {
  const { pathname } = useLocation()
  const isShared = pathname === '/s'
  const [toolbarContent, setToolbarContent] = useState(null)
  const [footerHidden, setFooterHidden] = useState(false)
  const [sidebarContent, setSidebarContent] = useState(null)
  const [mobileTab, setMobileTab] = useState('timeline')
  // The landing page brings its own header and footer
  const [bare, setBare] = useState(false)

  // The editor: a white page set into the pale blue frame, next to the sidebar
  const isApp = footerHidden && !isShared
  // The editor's header holds the search and tools, which arrive with the
  // events. Keep their room from the start so the page doesn't jump down.
  const hydrating = useTimelineStore((s) => s._hydrating)
  const awaitingToolbar = pathname === '/' && !IS_FIRST_VISIT && hydrating && !toolbarContent

  return (
    <BareContext.Provider value={setBare}>
    <ToolbarContext.Provider value={setToolbarContent}>
      <FooterContext.Provider value={setFooterHidden}>
        <SidebarContext.Provider value={setSidebarContent}>
          <MobileTabContext.Provider value={{ mobileTab, setMobileTab }}>
            <div className="min-h-dvh flex bg-frame safe-area-x">
              <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[1200] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-text-strong focus:shadow-lg"
              >
                Skip to content
              </a>
              {sidebarContent}

              <div className={clsx('flex-1 min-w-0 flex flex-col', isApp && 'app-page lg:pr-3')}>
                {!bare && <Header toolbarContent={toolbarContent} inPage={isApp} tall={awaitingToolbar} />}
                <main
                  id="main-content"
                  tabIndex={-1}
                  className={clsx(
                    'outline-none',
                    'flex-1',
                    isShared && 'mx-auto w-full max-w-5xl px-4 py-10',
                    isApp && 'bg-canvas pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-3'
                  )}
                >
                  {children}
                </main>
                {isApp && <div className="app-page-edge" aria-hidden="true"><div /></div>}
                {!footerHidden && !bare && <Footer />}
                <Toast />
              </div>
            </div>

            {isApp && (
              <BottomTabBar activeTab={mobileTab} onTabChange={setMobileTab} />
            )}
          </MobileTabContext.Provider>
        </SidebarContext.Provider>
      </FooterContext.Provider>
    </ToolbarContext.Provider>
    </BareContext.Provider>
  )
}
