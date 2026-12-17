import { embedUrl, type YouTubeVideo } from '../lib/youtube'

export default function YouTubePlayer({ video, title }: { video: YouTubeVideo; title: string }) {
  return (
    <div className={`yt ${video.shorts ? 'yt-shorts' : ''}`}>
      <iframe
        src={embedUrl(video)}
        title={`Vidéo : ${title}`}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    </div>
  )
}
