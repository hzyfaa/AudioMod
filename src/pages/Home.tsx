import { AudioPlayer } from "@/components/audio/AudioPlayer";

// Mobile first: one column from 320 px. The side padding never drops under
// 16 px and grows with a phone's rounded corners or notch (safe areas).
const Home = () => {
  return (
    <main className="flex min-h-dvh flex-col pt-[max(2.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(2.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] sm:px-6">
      <h1 className="sr-only">AudioMod</h1>
      <div className="m-auto w-full max-w-md md:max-w-4xl">
        <AudioPlayer />
      </div>
    </main>
  );
};

export default Home;
