import { useRoute } from './router';
import { Home } from './screens/Home';
import { Templates } from './screens/Templates';
import { Editor } from './screens/editor/Editor';
import { Toast } from './ui/Toast';

export function App() {
  const route = useRoute();
  return (
    <>
      {route.screen === 'home' ? <Home /> : route.screen === 'templates' ? <Templates /> : <Editor id={route.id} />}
      <Toast />
    </>
  );
}
