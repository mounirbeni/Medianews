import Header from '@/components/Header';
import Footer from '@/components/Footer';
import TabBar from '@/components/TabBar';
import AppScroll from '@/components/AppScroll';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell backdrop">
      <Header />
      <div id="appscroll" className="app-scroll">
        <main id="main" className="flex-1">{children}</main>
        <Footer />
      </div>
      <TabBar />
      <AppScroll />
    </div>
  );
}
