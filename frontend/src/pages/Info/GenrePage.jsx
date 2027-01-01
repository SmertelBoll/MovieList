import { Box, Typography, Card } from '@mui/material'
import { useEffect, useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { alertError } from '../../alerts'
import GeneralItemList from '../../components/GereralItemList/GeneralItemList'
import { getTmdbLanguage } from '../../utils/languages'
import {
    heroSectionSx, heroInnerSx, heroLandscapeSx,
    heroInfoSx, heroTitleSx, heroStatsSx, heroStatValueSx
} from './heroStyles'
import { tmdbGet } from '../../utils/tmdbApi'
import CenteredState from '../../components/CenteredState'
import usePageTitle from '../../hooks/usePageTitle'


function GenrePage() {
    const { id } = useParams()
    const { typeTMDB, language } = useSelector((state) => state.config);
    const tmdbLanguage = getTmdbLanguage(language);

    const [genre, setGenre] = useState(null)
    const [isLoading, setIsLoading] = useState(true)
    usePageTitle(genre?.name)
    const [totalItems, setTotalItems] = useState(null)


    useEffect(() => {
        setIsLoading(true)

        tmdbGet('/genre/movie/list', { language: tmdbLanguage })
            .then((data) => {
                const currentGenre = data.genres.find(g => g.id === parseInt(id))
                setGenre(currentGenre)

                const endpoint = '/discover'

                let params = {
                    language: tmdbLanguage,
                    with_genres: id,
                    page: 1
                };

                Promise.all(
                    typeTMDB.map(type =>
                        tmdbGet(`${endpoint}/${type}`, params)
                            .then(data => ({
                                totalResults: data.total_results
                            }))
                    )
                )
                    .then((responses) => {
                        setTotalItems(responses.reduce((sum, r) => sum + r.totalResults, 0))
                        setIsLoading(false)
                    })
                    .catch((err) => {
                        console.warn(err)
                        alertError(err, "Failed to load genre")
                        setIsLoading(false)
                    });
            })
    }, [id, typeTMDB, tmdbLanguage])

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {isLoading ? (
                <CenteredState minHeight={400} loading />
            ) : !genre ? (
                <CenteredState minHeight={400}>Genre not found</CenteredState>
            ) : (
                <>
                    {/* Hero Section */}
                    <Box sx={{
                        ...heroSectionSx,
                        bgcolor: 'bg.second',
                    }}>
                        <Box sx={heroInnerSx}>
                            {/* Genre Icon */}
                            <Card sx={{
                                ...heroLandscapeSx,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden'
                            }}>
                                <Box sx={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '100%',
                                    height: '100%',
                                    background: 'bg.second',
                                    borderRadius: 1,
                                    p: 2
                                }}>
                                    <Typography variant="h1" color="text.main" sx={{
                                        fontWeight: 'bold',
                                        fontSize: { xs: '3rem', md: '4rem' },
                                        lineHeight: 1,
                                        mb: 1
                                    }}>
                                        {genre.name?.charAt(0) || 'G'}
                                    </Typography>
                                    <Typography variant="h6" color="text.main" sx={{
                                        fontWeight: 'medium',
                                        textAlign: 'center',
                                        opacity: 0.8
                                    }}>
                                        {genre.name || 'Genre'}
                                    </Typography>
                                </Box>
                            </Card>

                            {/* Genre Info */}
                            <Box sx={{ color: "text.main", ...heroInfoSx }}>
                                <Typography variant="heroTitle" sx={heroTitleSx}>
                                    {genre.name || 'Unknown Genre'}
                                </Typography>

                                {/* Statistics in Hero Section */}
                                <Box sx={heroStatsSx}>
                                    <Box sx={{ textAlign: "center" }}>
                                        <Typography variant="h4" sx={heroStatValueSx}>
                                            {totalItems}
                                        </Typography>
                                        <Typography variant="body2" sx={{ opacity: 0.8 }}>
                                            Total Items
                                        </Typography>
                                    </Box>
                                </Box>
                            </Box>
                        </Box>
                    </Box>

                    {/* Items Section */}
                    <GeneralItemList
                        dbType="tmdb"
                        urlParams={{ with_genres: id }}
                        isPreperedData={false}
                        preperedData={false}
                        pageType="genre"
                        pageTitle="Filmography"
                        isSearch={false}
                        isSort={true}
                    />
                </>
            )}
        </Box>
    )
}

export default GenrePage
