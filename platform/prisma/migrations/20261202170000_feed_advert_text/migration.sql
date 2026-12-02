-- A job from an employer's official job feed: its advert text as the feed gave it, read instead of opening the page
ALTER TABLE "InboxItem" ADD COLUMN "advertText" TEXT;
