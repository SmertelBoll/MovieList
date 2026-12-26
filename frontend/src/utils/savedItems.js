import instance from '../axios';

// Full data of a saved copy (rating, comment, date, tags, episodes). The saved index has only the basics, so
// editing fetches the rest here.
export const fetchSavedDoc = async (mediaType, mongoId) => {
    const res = await instance.get(`/${mediaType}/mongo/${mongoId}`);
    return res.data.results;
};
