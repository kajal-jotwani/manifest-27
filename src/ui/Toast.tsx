import { hush, useEditor } from '../store/editor';
import { Icon } from './Icon';

export function Toast() {
  const notice = useEditor((s) => s.notice);
  return (
    <div className="toast-place" role="status">
      {notice && (
        <div className="toast">
          <span>{notice.text}</span>
          {notice.action && <button type="button" onClick={() => { const { run } = notice.action!; hush(); run(); }}>{notice.action.name}</button>}
          <button type="button" aria-label="Close this message" onClick={hush}><Icon name="close" size={18} /></button>
        </div>
      )}
    </div>
  );
}
