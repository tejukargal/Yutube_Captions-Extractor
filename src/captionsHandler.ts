import { getVideoDetails } from 'youtube-caption-extractor';
import { CaptionsRequestBody, HandlerResult, VideoDetails } from './config';

export const captionsHandler = async (
  body: CaptionsRequestBody
): Promise<HandlerResult> => {
  try {
    const { videoInput, lang = 'en' } = body;

    if (!videoInput) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: 'Video URL or ID is required'
        }),
      }
    }

    const videoId = extractVideoId(videoInput);
    const result = await fetchVideoDetailsWithFallback(videoId, lang);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        success: true, 
        data: {
          ...result.videoDetails,
          videoId
        },
        fallbackUsed: result.fallbackUsed,
        originalLang: lang,
        actualLang: result.actualLang
      }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        success: false,
        error: (error as Error).message || 'Failed to fetch video captions',
      }),
    };
  }
};

const extractVideoId = (input: string): string => {
  const youtubeRegex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = input.match(youtubeRegex);

  if (match && match[1]) {
    return match[1];
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(input.trim())) {
    return input.trim();
  }

  throw new Error('Invalid YouTube URL or video ID');
};

interface FallbackResult {
  videoDetails: VideoDetails;
  fallbackUsed: boolean;
  actualLang: string;
}

const fetchVideoDetailsWithFallback = async (
  videoID: string,
  lang = 'en'
): Promise<FallbackResult> => {
  try {
    // First, try to get captions in the requested language
    const details: VideoDetails = await getVideoDetails({ videoID, lang });
    console.log(`Video details fetched in ${lang}:`, { title: details.title, subtitlesCount: details.subtitles.length });
    return {
      videoDetails: details,
      fallbackUsed: false,
      actualLang: lang
    };
  } catch (error) {
    console.error(`Error fetching video details in ${lang}:`, error);
    
    // If the requested language is not English and it failed, try English as fallback
    if (lang !== 'en') {
      try {
        console.log(`${lang} captions not available, trying English fallback...`);
        const englishDetails: VideoDetails = await getVideoDetails({ videoID, lang: 'en' });
        console.log('English fallback successful:', { title: englishDetails.title, subtitlesCount: englishDetails.subtitles.length });
        return {
          videoDetails: englishDetails,
          fallbackUsed: true,
          actualLang: 'en'
        };
      } catch (englishError) {
        console.error('English fallback also failed:', englishError);
        throw new Error(`No captions available in ${lang} or English for this video`);
      }
    }
    
    // If English was already requested and failed, throw the original error
    throw new Error(`No ${lang} captions available for this video`);
  }
};
