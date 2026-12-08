CREATE TRIGGER broadcast_photo_retained AFTER UPDATE OF status,expires_at ON media
WHEN (NEW.expires_at IS NOT NULL OR NEW.status<>'attached')
 AND EXISTS(SELECT 1 FROM broadcasts WHERE photo_id=NEW.id)
BEGIN
 UPDATE media SET status='attached',expires_at=NULL WHERE id=NEW.id;
END;
